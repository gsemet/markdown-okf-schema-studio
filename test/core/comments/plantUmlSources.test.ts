/**
 * The elements of a PlantUML sequence, class, state, component, use case and deployment diagram
 * (CR 733): each written form is listed with its id or ends, its stored text and its positions, what
 * is never an element is not, what the source does not write is not, and a thread on an element finds
 * it again as an element of a Mermaid diagram is found.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { DiagramElement } from "../../../src/core/comments/diagramSource";
import { diagramTargetOf, findDiagramTarget } from "../../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { readPlantUml } from "../../../src/core/comments/plantUmlSource";
import { readDiagram } from "../../../src/core/comments/readDiagram";

const lines = (...all: string[]): string => all.join("\n");
const uml = (...all: string[]): string => lines("@startuml", ...all, "@enduml");

/** One element as `kind id-or-ends "text" start-end`. */
const shown = ({ element, id, from, to, text, start, end }: DiagramElement): string =>
  `${element} ${from === undefined ? id ?? "-" : `${from}>${to}`} ${JSON.stringify(text)} ${start.line}:${start.column}-${end.line}:${end.column}`;

/** The elements without their positions. */
const named = (source: string): string[] | undefined =>
  readDiagram(source, "plantuml")?.elements.map((element) => shown(element).replace(/ \d+:\d+-\d+:\d+$/u, ""));

const boxes = (source: string): string[] =>
  (readPlantUml(source)?.elements ?? []).filter(({ element }) => element === "box").map(({ id }) => id!);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733 C2: a sequence diagram lists participants, messages and titled or coloured boxes with their positions", () => {
  const source = uml(
    "' Alice -> Nobody: a comment",
    "title Sequence",
    "autonumber",
    "participant \"Control room\" as CR",
    "actor User as \"The user\"",
    "participant Vehicle order 3 #99FF99",
    "box \"Fleet\" #pink",
    "  database DB <<store>>",
    "end box",
    "box #LightBlue",
    "  collections C",
    "end box",
    "box",
    "  queue Q",
    "end box",
    "User -> CR: release 🎉 route",
    "CR --> User",
    "Vehicle <- CR : back",
    "CR ->> \"Alice B\" ++ #gold: async",
    "return done",
    "alt ok",
    "  CR -[#red]> Vehicle: inside",
    "else not",
    "  CR x-- Vehicle: lost",
    "end",
    "== later ==",
    "...",
    "note over CR, Vehicle : a note",
    "note right of CR",
    "  User -> Nobody : in a note",
    "end note",
    "activate Early",
    "ref over CR, Other : elsewhere",
    "CR -> CR : self",
  );
  assert.deepEqual(readDiagram(source, "plantuml")?.elements.map(shown), [
    "box CR \"\\\"Control room\\\"\" 5:13-5:26",
    "box User \"\\\"The user\\\"\" 6:15-6:24",
    "box Vehicle \"Vehicle\" 7:13-7:19",
    "subgraph - \"\\\"Fleet\\\"\" 8:5-8:11",
    "box DB \"DB\" 9:12-9:13",
    "subgraph - \"#LightBlue\" 11:5-11:14",
    "box C \"C\" 12:15-12:15",
    "box Q \"Q\" 15:9-15:9",
    "arrow User>CR \": release 🎉 route\" 17:11-17:27",
    "arrow CR>User \"-->\" 18:4-18:6",
    "arrow Vehicle>CR \": back\" 19:15-19:20",
    "box Alice B \"Alice B\" 20:9-20:15",
    "arrow CR>Alice B \": async\" 20:26-20:32",
    "arrow CR>Vehicle \": inside\" 23:22-23:29",
    "arrow CR>Vehicle \": lost\" 25:17-25:22",
    "box Early \"Early\" 33:10-33:14",
    "box Other \"Other\" 34:14-34:18",
    "arrow CR>CR \": self\" 35:10-35:15",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733: a box title after an ideographic space or a form feed is stored whole, where it stands", () => {
  for (const blank of ["\u3000", "\f"]) {
    const source = uml(`box ${blank}Fleet #pink`, "participant A", "end box");
    assert.deepEqual(readDiagram(source, "plantuml")?.elements.map(shown),
      ["subgraph - \"Fleet\" 2:6-2:10", "box A \"A\" 3:13-3:13"], JSON.stringify(blank));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733 C22: messages from and to the outside keep its sign, and a self message and a return", () => {
  const source = uml("[-> A : in", "A ->] : out", "?-> A", "A -> A : self", "[o-> A : o", "A ->o] : p", "return r");
  assert.deepEqual(named(source), [
    "box A \"A\"", "arrow [>A \": in\"", "arrow A>] \": out\"", "arrow ?>A \"->\"", "arrow A>A \": self\"",
    "arrow [>A \": o\"", "arrow A>] \": p\"",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733 C2: a class diagram lists classes, interfaces, enums, packages and relations", () => {
  const source = uml(
    "skinparam class {",
    "  BackgroundColor white",
    "}",
    "hide empty members",
    "left to right direction",
    "class Document {",
    "  +title: String",
    "  {static} count()",
    "}",
    "class \"Long name\" as L <<entity>> #red",
    "abstract class Base<T>",
    "enum Colour",
    "interface Shape",
    "Document \"1\" *-- \"many\" Diagram : contains",
    "Base <|-- Document",
    "Shape <|.. Base #line:red : does",
    "Colour -[#blue,dashed]down-> Shape",
    "Diagram o-- Late",
    "class Late {}",
    "package \"Some Group\" {",
    "  class Inner extends Outer implements Shape",
    "}",
    "namespace N.sub {",
    "  class Deep",
    "}",
    "Late : +field",
  );
  assert.deepEqual(named(source), [
    "box Document \"Document\"",
    "box L \"\\\"Long name\\\"\"",
    "box Base \"Base\"",
    "box Colour \"Colour\"",
    "box Shape \"Shape\"",
    "box Diagram \"Diagram\"",
    "arrow Document>Diagram \": contains\"",
    "arrow Base>Document \"<|--\"",
    "arrow Shape>Base \": does\"",
    "arrow Colour>Shape \"-[#blue,dashed]down->\"",
    "arrow Diagram>Late \"o--\"",
    "box Late \"Late\"",
    "subgraph Some Group \"\\\"Some Group\\\"\"",
    "box Inner \"Inner\"",
    "arrow Inner>Outer \"extends\"",
    "box Outer \"Outer\"",
    "arrow Inner>Shape \"implements\"",
    // A parent named after the keyword is one of the package: the engine draws a second Shape there.
    "box Shape \"Shape\"",
    "subgraph N.sub \"N.sub\"",
    "box Deep \"Deep\"",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733 C2: a state diagram lists simple states, composite states as groups and transitions", () => {
  const source = lines(
    "@startuml machine",
    "[*] --> First",
    "state \"Long\" as s1 : it waits",
    "First --> s1 : go",
    "state Active {",
    "  [*] -> Running",
    "  --",
    "  Running -up-> Paused",
    "}",
    "s1 --> [*] : done",
    "s1 : text",
    "Active --> First",
    "Active[H] --> s1",
    "@enduml",
  );
  assert.deepEqual(named(source), [
    "arrow [*]>First \"-->\"",
    "box First \"First\"",
    "box s1 \"\\\"Long\\\"\"",
    "arrow First>s1 \": go\"",
    "subgraph Active \"Active\"",
    "arrow [*]>Running \"->\"",
    "box Running \"Running\"",
    "arrow Running>Paused \"-up->\"",
    "box Paused \"Paused\"",
    "arrow s1>[*] \": done\"",
    "arrow Active>First \"-->\"",
    "arrow Active[H]>s1 \"-->\"",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733 C2: component, use case and deployment forms list their elements under the ids the engine names them with", () => {
  const source = uml(
    "actor User",
    ":Admin: as ad",
    "[First step] as fc",
    "[Other part]",
    "(Pay)",
    "usecase \"Refund it\" as R",
    "component C {",
    "  [Deep]",
    "}",
    "node N {",
    "}",
    "database D",
    "cloud \"The cloud\" {",
    "}",
    "() \"An interface\" as I",
    "interface J",
    "User --> (Pay)",
    "fc ..> [Other part] : use",
    "I - [First step]",
    "(Pay) .> (R) : <<include>>",
    ":Admin: --> R",
    "component Big [",
    "  [Not] --> [This] here",
    "]",
    "usecase U as \"two",
    "lines\"",
    "frame F {",
    "  agent ag",
    "}",
  );
  assert.deepEqual(named(source), [
    "box User \"User\"",
    "box ad \":Admin:\"",
    "box fc \"[First step]\"",
    "box Other part \"Other part\"",
    "box Pay \"Pay\"",
    "box R \"\\\"Refund it\\\"\"",
    "subgraph C \"C\"",
    "box Deep \"Deep\"",
    "subgraph N \"N\"",
    "box D \"D\"",
    "subgraph The cloud \"\\\"The cloud\\\"\"",
    "box I \"\\\"An interface\\\"\"",
    "box J \"J\"",
    "arrow User>Pay \"-->\"",
    "arrow fc>Other part \": use\"",
    // A short form names the engine's own element, not the one declared under another id.
    "arrow I>First step \"-\"",
    "box First step \"First step\"",
    "arrow Pay>R \": <<include>>\"",
    "box Admin \"Admin\"",
    "arrow Admin>R \"-->\"",
    "box Big \"Big\"",
    "box U \"U\"",
    "subgraph F \"F\"",
    "box ag \"ag\"",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S10
test("CR 733 C23, C27: pseudo states, diamonds, ports, notes, circles of a link alone and cut relations are no elements", () => {
  const states = uml(
    "state c <<choice>>",
    "state f <<fork>>",
    "state j <<join>>",
    "state e <<end>>",
    "[*] --> c",
    "c --> f",
    "f --> j",
    "j --> e",
    "note right of c : why",
    "note \"free\" as N1",
    "N1 .. c",
  );
  assert.deepEqual(named(states), [
    "arrow [*]>c \"-->\"", "arrow c>f \"-->\"", "arrow f>j \"-->\"", "arrow j>e \"-->\"",
  ]);
  assert.deepEqual(named(uml("bar ()-- foo", "foo --() baz")), ["arrow bar>foo \"()--\"", "box foo \"foo\"", "arrow foo>baz \"--()\""]);
  // A declared circle is a box.
  assert.deepEqual(boxes(uml("() bar", "interface baz", "bar ()-- foo", "foo --() baz")), ["bar", "baz", "foo"]);
  assert.deepEqual(boxes(uml("diamond dm", "<> other", "class A", "A --> dm", "dm --> other")), ["A"]);
  assert.deepEqual(boxes(uml("component C {", "  port p", "  portin pi", "  portout po", "}", "p --> [X]")), ["X"]);
  assert.deepEqual(named(uml("class A", "class B", "class C", "A -- B", "(A, B) .. C")),
    ["box A \"A\"", "box B \"B\"", "box C \"C\""]);
  assert.deepEqual(named(uml("A -[hidden]-> B", "class A")), ["box A \"A\"", "box B \"B\""]);
  // The frame `N` of `namespace N.sub` is written nowhere.
  assert.deepEqual(named(uml("namespace N.sub {", "}")), ["subgraph N.sub \"N.sub\""]);
  // CR 763: the engine draws on the first page the head of a participant that a later page first names,
  // so it is listed; the message of the later page is not.
  assert.deepEqual(named(uml("A -> B", "activate B", "deactivate B", "destroy A", "newpage", "A -> C")),
    ["box A \"A\"", "arrow A>B \"->\"", "box B \"B\"", "box C \"C\""]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S10
test("CR 733 C2: comments, the lines before the block, a second block and a second page write no element", () => {
  const source = lines(
    "A -> Before",
    "@startuml(id=one)",
    "' A -> Commented",
    "/' A -> Block",
    "   A -> Block2 '/",
    "/' c '/ A -> B : x /' trailing '/",
    "legend right",
    "  A -> Legend",
    "endlegend",
    "title",
    "  A -> Title",
    "end title",
    "<style>",
    "  A -> Style",
    "</style>",
    "@enduml",
    "@startuml",
    "A -> Second",
    "@enduml",
  );
  assert.deepEqual(named(source), ["box A \"A\"", "box B \"B\"", "arrow A>B \": x\""]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S10
test("CR 733: a frame without a name is no element, and what it holds is listed", () => {
  const source = uml(
    "package \"G\" {", "  [A]", "}",
    "cloud {", "  [Example 1]", "  frame #LightBlue {", "    [Inner]", "  }", "}",
    "node <<server>> {", "  [Held]", "}",
    "[A] --> [Example 1]", "[Inner] --> [Held]",
  );
  assert.deepEqual(named(source), [
    "subgraph G \"\\\"G\\\"\"", "box A \"A\"", "box Example 1 \"Example 1\"", "box Inner \"Inner\"", "box Held \"Held\"",
    "arrow A>Example 1 \"-->\"", "arrow Inner>Held \"-->\"",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733: hiding, showing or removing what has a stereotype leaves the source readable", () => {
  for (const command of ["hide <<x>> circle", "show <<x>> members", "remove <<x>>", "hide   <<x>>   stereotype"]) {
    assert.deepEqual(named(uml("class A <<x>>", "class B", command, "A -- B")), ["box A \"A\"", "box B \"B\"", "arrow A>B \"--\""], command);
    assert.deepEqual(named(uml("participant A <<x>>", command, "A -> A : go")), ["box A \"A\"", "arrow A>A \": go\""], command);
  }
  // A box may be called `hide`: a link from it is no command.
  assert.deepEqual(named(uml("class hide", "class B", "hide  --> B")), ["box hide \"hide\"", "box B \"B\"", "arrow hide>B \"-->\""]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733: a participant first named by a note or a ref is listed where its name stands", () => {
  const source = uml("A -> B", "note over o : x", "ref over f, \"e f\" : y", "note over e, r", "text", "end note");
  assert.deepEqual(readDiagram(source, "plantuml")?.elements.filter(({ element }) => element === "box").map(shown), [
    "box A \"A\" 2:1-2:1", "box B \"B\" 2:6-2:6", "box o \"o\" 3:11-3:11", "box f \"f\" 4:10-4:10",
    "box e f \"e f\" 4:14-4:16", "box e \"e\" 5:11-5:11", "box r \"r\" 5:14-5:14",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733: a box line with a title, stereotypes and a colour lists its title, else its colour", () => {
  const titled = (head: string): string[] => named(uml(head, "participant A", "end box"))!.filter((one) => one.startsWith("subgraph"));
  assert.deepEqual(titled("box Fleet of cars  <<a>> #red"), ["subgraph - \"Fleet of cars\""]);
  assert.deepEqual(titled("box \"Fleet\" <<a>> <<b>> #red"), ["subgraph - \"\\\"Fleet\\\"\""]);
  assert.deepEqual(titled("box <<a>> #red"), ["subgraph - \"#red\""]);
  assert.deepEqual(titled("box#Orange"), ["subgraph - \"#Orange\""]);
  assert.deepEqual(titled("box"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 733 C2: another type, another @start, an object diagram, an unreadable source and too many arrows give no element", () => {
  for (const source of [
    "@startmindmap\n* a\n@endmindmap",
    "@startgantt\n[a] lasts 1 day\n@endgantt",
    uml("start", ":do it;", "stop"),
    uml("(*) --> \"a\""),
    uml("class A", "object o"),
    uml("map m {", "a => b", "}"),
    uml("json j {", "\"a\": 1", "}"),
    uml("class A", "nonsense that no statement is"),
    uml("package P {", "class A", "}", "}"),
    uml("note left of A", "never closed"),
    uml(...Array.from({ length: 501 }, (_, index) => `A -> B : ${index}`)),
    uml(...Array.from({ length: 501 }, (_, index) => `class C${index} extends D`), "A --> B", ...Array.from({ length: 501 }, () => "A --> B")),
  ]) {
    assert.equal(readDiagram(source, "plantuml"), undefined, source.slice(0, 60));
  }
  assert.equal(readPlantUml(uml(...Array.from({ length: 500 }, (_, index) => `A -> B : ${index}`)))?.elements.length, 502);
  assert.equal(readDiagram("A -> B", "drawio"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S10
test("CR 733 C6: what a variable, a definition, a procedure, a loop or a call writes is not listed, the rest is", () => {
  const source = uml(
    "!$name = \"Var\"",
    "!define SHORT Long",
    "!definelong MACRO()",
    "class InMacro",
    "!enddefinelong",
    "!procedure $make($x)",
    "class $x",
    "A --> $x",
    "!endprocedure",
    "!function $double($a) !return $a + $a",
    "!while 1 == 0",
    "class InWhile",
    "!endwhile",
    "!foreach $i in [1]",
    "class InLoop",
    "!endfor",
    "!$data = {",
    "  \"class Data\": 1",
    "}",
    "class Written",
    "class $name",
    "class SHORT",
    "$make(Called)",
    "MACRO()",
    "Written --> Other : $name",
    "Written --> Other : plain",
    "Written --> Other : SHORT",
    "!if %true()",
    "class Conditional",
    "!endif",
  );
  assert.deepEqual(named(source), [
    "box Written \"Written\"", "box Other \"Other\"", "arrow Written>Other \": plain\"", "box Conditional \"Conditional\"",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S10
test("CR 733 C29: each form that includes a file leaves the source readable and lists no element of its own", () => {
  for (const include of ["!include a.puml", "!include../a.puml", "!includeurl http://x.invalid/a", "!include_many a.puml",
    "!include_once a.puml", "!includesub a.puml!PART", "!import b.zip", "  !INCLUDE <C4/C4_Context>"]) {
    const source = uml("class Before", include, "class After", "Person(user, \"User\")", "LAYOUT_TOP_DOWN", "Before --> After");
    assert.deepEqual(named(source), ["box Before \"Before\"", "box After \"After\"", "arrow Before>After \"-->\""], include);
    assert.equal(readPlantUml(source)?.shape.includes, true, include);
  }
  assert.equal(readPlantUml(uml("!includedef x", "class A"))?.shape.includes, false);
});

const element = (source: string, match: Partial<DiagramElement>): DiagramElement => {
  const found = readDiagram(source, "plantuml")!.elements.find((one) =>
    Object.entries(match).every(([key, value]) => one[key as keyof DiagramElement] === value));
  assert.ok(found, JSON.stringify(match));
  return found;
};

/** What a thread on the element `match` of `before` finds in `after`, as `id-or-ends "text" line`. */
function after(before: string, match: Partial<DiagramElement>, later: string): string | undefined {
  const found = findDiagramTarget(readDiagram(later, "plantuml")!, diagramTargetOf(element(before, match), 1));
  return found && `${found.from === undefined ? found.id ?? "-" : `${found.from}>${found.to}`} ${found.text} ${found.start.line}`;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S4
test("CR 733 C3: a thread finds its element again by its id or ends, then its text, in every type", () => {
  // Sequence: a renamed label keeps the participant; a message keeps its ends, or its label.
  const sequence = uml("participant \"One\" as A", "A -> B : hello", "A -> B : bye");
  assert.equal(after(sequence, { id: "A" }, uml("participant \"Two\" as A", "A -> B")), "A \"Two\" 2");
  assert.equal(after(sequence, { text: ": bye" }, uml("A -> B : bye", "A -> B : hello")), "A>B : bye 2");
  assert.equal(after(sequence, { text: ": bye" }, uml("A -> Renamed : bye")), "A>Renamed : bye 2");
  // Class: the same name in two packages is told apart by its text, then by the nearest place.
  const packages = uml("package P {", "class A", "}", "package Q {", "class \"a\" as A", "}");
  assert.equal(after(packages, { text: "\"a\"" }, packages), "A \"a\" 6");
  assert.equal(after(packages, { id: "A", text: "A" }, packages), "A A 3");
  assert.equal(after(packages, { id: "P" }, uml("package P {", "class Z", "}")), "P P 2");
  assert.equal(after(uml("class A", "class B"), { id: "B" }, uml("class A")), undefined);
  // State and component: a changed id is found by its label when that stands once.
  const state = uml("state \"Ready\" as s1", "[*] --> s1 : go");
  assert.equal(after(state, { id: "s1" }, uml("state \"Ready\" as s2", "[*] --> s2 : go")), "s2 \"Ready\" 2");
  assert.equal(after(state, { id: "s1" }, uml("state \"Ready\" as s2", "state \"Ready\" as s3")), "s2 \"Ready\" 2");
  assert.equal(after(state, { text: ": go" }, uml("state \"Ready\" as s1", "[*] --> s2 : go")), "[*]>s2 : go 3");
  const component = uml("[A] --> [B]", "[C] --> [D]");
  assert.equal(after(component, { element: "arrow", from: "A" }, uml("[A] --> [E]", "[C] --> [D]")), undefined,
    "a bare link names no arrow once its ends are gone");
  assert.equal(after(component, { element: "arrow", from: "C" }, uml("[C] --> [D] : now", "[A] --> [B]")), "C>D : now 2");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S5
test("CR 733 C3: a stored thread on a PlantUML element is read in a fence and a directive, and left to the render in a diagram file", async () => {
  const source = uml("Alice -> Bob : Hello");
  const target = diagramTargetOf(element(source, { element: "arrow" }), 1);
  assert.deepEqual(target.start, { line: 2, column: 14 });
  assert.deepEqual(target.end, { line: 2, column: 20 });
  assert.equal(target.text, ": Hello");
  const id = "t_9c8d7e6f";
  const comment = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Why?" };
  const block = serializeThreadBlock(id, false, [comment], "\n", target);
  const around = (diagram: string): string =>
    lines(markerText(id, "start"), "", diagram, "", markerText(id, "end"), "", block, "");
  for (const diagram of [lines("```plantuml", source, "```"), lines("```{plantuml}", source, "```")]) {
    const [thread] = (await readThreadSource(around(diagram))).threads;
    assert.equal(thread!.element?.name, "message:0", diagram);
  }
  const [file] = (await readThreadSource(around("![a](one.puml)"))).threads;
  assert.equal(file!.element, undefined);
  assert.equal(file!.fileDiagram, true);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S5
test("CR 734 C6: what stands above @startuml and a byte order mark leave the elements and their places in the whole text", () => {
  const source = uml("class Foo", "Foo --> Bar : uses");
  const listed = (text: string): string[] | undefined => readDiagram(text, "plantuml")?.elements.map(shown);
  const expected = (down: number): string[] => [
    `box Foo "Foo" ${2 + down}:7-${2 + down}:9`,
    `box Bar "Bar" ${3 + down}:9-${3 + down}:11`,
    `arrow Foo>Bar ": uses" ${3 + down}:13-${3 + down}:18`,
  ];
  assert.deepEqual(listed(source), expected(0));
  for (const above of [
    ["", ""],
    ["' a comment", "", "skinparam monochrome true", "words the engine never reads"],
    ["!define Foo Other", "!definelong Bar()", "!procedure $p()", "!$v = {", "!include other.puml", "newpage"],
    ["/' a comment that is not closed", "!function $f()", "class Never \\"],
  ]) {
    const text = lines(...above, source);
    assert.deepEqual(listed(text), expected(above.length), above.join(" | "));
    // Nothing above is read: it includes nothing and defines no name.
    const { includes, macros } = readPlantUml(text)!.shape;
    assert.deepEqual([includes, macros.size], [false, 0], above.join(" | "));
  }
  assert.deepEqual(listed(`\uFEFF${source}`), expected(0), "a byte order mark");
  assert.deepEqual(listed(`\uFEFF\n\n${source}`), expected(2), "a byte order mark and blank lines");
  assert.deepEqual(listed("\uFEFFclass Foo\nFoo --> Bar : uses"), [
    "box Foo \"Foo\" 1:7-1:9", "box Bar \"Bar\" 2:9-2:11", "arrow Foo>Bar \": uses\" 2:13-2:18",
  ], "no @startuml");
  // Only the first block and its first page are drawn.
  assert.deepEqual(listed(lines(source, uml("class Second", "Foo --> Second"))), expected(0), "a second block");
  assert.deepEqual(listed(uml("class Foo", "Foo --> Bar : uses", "newpage", "class Second")), expected(0), "a second page");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 734 C6: a thread on an element of a fence is found with lines above @startuml", async () => {
  const source = uml("class Foo", "Foo --> Bar : uses");
  const above = lines("!define Foo Other", "!include other.puml", source);
  const id = "t_9c8d7e6f";
  const comment = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Why?" };
  const block = serializeThreadBlock(id, false, [comment], "\n", diagramTargetOf(element(above, { element: "box", id: "Foo" }), 1));
  const [thread] = (await readThreadSource(
    lines(markerText(id, "start"), "", "```plantuml", above, "```", "", markerText(id, "end"), "", block, ""),
  )).threads;
  assert.ok(thread!.element);
});
