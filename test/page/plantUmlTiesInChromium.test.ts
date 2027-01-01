/**
 * The elements of a PlantUML sequence, class, state, component, use case and deployment diagram as
 * the built-in engine draws them (CR 733), on the real preview page in Chromium: each element the
 * source lists is tied to one thing drawn, each thing drawn that is an element to one listed, and
 * what is in doubt to none. Skipped, with a message, when no Chromium starts
 * (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { build } from "esbuild";
import type { Page } from "playwright-core";

import { renderPlantUmlDiagrams } from "../../src/core/render/plantUmlRenderer";
import { exited, fakeRunner, hostOf } from "../core/render/plantUmlFakes";
import { openPreviewPage } from "./chartPage";
import { TIMEOUT_MS } from "./chromiumPage";
import { answerIncludes } from "./diagramPickPage";

const ROOT = path.resolve(__dirname, "../../..");
const lines = (...all: string[]): string => all.join("\n");
const uml = (...all: string[]): string => lines("@startuml", ...all, "@enduml");
const fenced = (source: string): string => `\`\`\`plantuml\n${source}\n\`\`\``;

/** What one diagram of the page gives: the elements tied to nothing, and what is drawn that no element is tied to. */
interface Ties {
  state: string | null;
  listed: number;
  untied: string[];
  unused: string[];
  /** Elements tied to a drawing that says another name, other ends or another label. */
  wrong: string[];
}

/** In the page: what each diagram's drawing ties, by the module the preview uses. */
const PROBE = `
import { createDrawings, diagramsIn } from "./src/page/modules/diagramElements";
import { diagramSourceText, layOut } from "./src/page/modules/diagramLayout";
import { readPlantUmlDrawn } from "./src/page/modules/plantUmlDrawn";
import { readDiagram } from "./src/core/comments/readDiagram";

globalThis.__ties = () => {
  const drawings = createDrawings(document, window);
  return diagramsIn(document.body).map((diagram) => {
    const image = diagram.querySelector("img");
    const source = diagramSourceText(diagram);
    const listed = (source === undefined ? undefined : readDiagram(source, "plantuml"))?.elements ?? [];
    const drawing = image ? drawings(diagram, image) : undefined;
    const found = listed.map((entry) => ({ ...entry, drawn: drawing?.find(entry.element, entry.name) }));
    const drawn = image ? layOut(document, window, image.getAttribute("src"), readPlantUmlDrawn)?.read : undefined;
    const areas = new Set(found.flatMap(({ drawn }) => (drawn ? [JSON.stringify(drawn.area)] : [])));
    const paths = new Set(found.flatMap(({ drawn }) => (drawn?.line ? [drawn.line.path] : [])));
    const unused = drawn ? [
      ...drawn.heads.filter((head) => !head.tail && !areas.has(JSON.stringify(head.area))).map((head) => "box " + head.name),
      ...drawn.frames.filter((frame) => !areas.has(JSON.stringify(frame.area))).map((frame) => "subgraph " + frame.title),
      ...drawn.nodes.filter((node) => !/^(?:(?:start|end):|GMN\\d+$)/.test(node.name) && !areas.has(JSON.stringify(node.area)))
        // The engine makes up a name for the circle a link alone makes.
        .map((node) => "node " + node.name.replace(/^.*lol\\d+$/, "circle")),
      ...[...drawn.messages, ...drawn.links].filter(({ arrow }) => !paths.has(arrow.line.path))
        .map(({ texts }) => "arrow " + texts.map((text) => text.text).join(" ").trim()),
    ] : ["no drawing"];
    const plain = (name) => name.replace(/[^A-Za-z0-9_\\-. ]/gu, ".").replace(/^.*\\.(?!$)/, "");
    const letters = (text) => text.replace(/<U\\+([0-9A-F]+)>/g, (_all, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/\\\\n/g, "").replace(/\\[\\[[^ ]* |\\]\\]/g, "").replace(/[^\\p{L}\\p{N}]/gu, "");
    const named = new Map([...(drawn?.heads ?? []).map((head) => [head.uid, head.name]), ...(drawn?.nodes ?? []).map((node) => [node.id, node.name])]);
    const wrong = !drawn ? [] : found.flatMap(({ element, name, id, from, to, text, drawn: tied }) => {
      if (!tied) return [];
      if (element !== "arrow") {
        const area = JSON.stringify(tied.area);
        const on = [...drawn.heads, ...drawn.nodes].find((one) => JSON.stringify(one.area) === area);
        return id === undefined || (on && plain(on.name) === plain(id)) ? [] : [name + " is drawn as " + on?.name];
      }
      const arrow = [...drawn.messages, ...drawn.links].find((one) => one.arrow.line.path === tied.line.path);
      const said = letters(arrow.texts.map((one) => one.text).join(""));
      if (text.startsWith(":") && !said.includes(letters(text))) return [name + " says " + said];
      // An end that is no box has a name of its own in the drawing, or none.
      const ends = arrow.ends.map((end) => named.get(end));
      const off = [from, to].filter((end) => listed.some((one) => one.element !== "arrow" && one.id === end)
        && !ends.some((one) => one !== undefined && plain(one) === plain(end)));
      return off.length === 0 ? [] : [name + " joins " + ends.join(" and ")];
    });
    return {
      wrong,
      state: diagram.getAttribute("data-render-state"),
      listed: listed.length,
      untied: found.filter(({ drawn }) => !drawn).map(({ element, name }) => element + " " + name),
      unused,
    };
  });
};
`;

let probe: Promise<string> | undefined;
const probeScript = (): Promise<string> => {
  probe ??= build({
    stdin: { contents: PROBE, resolveDir: ROOT, loader: "ts" },
    bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
  }).then((result) => result.outputFiles[0]!.text);
  return probe;
};

/** A JAR or a `plantuml` command in place of the page's engine, which returns for each source its drawing of `svgs`. */
interface ByHost {
  readonly program: "jar" | "command";
  readonly svgs: readonly string[];
}

const byHostOf = (sources: readonly string[], { program, svgs }: ByHost) => async (html: string, workspaceRoot: string) => {
  const jarPath = program === "jar" ? path.join(workspaceRoot, "plantuml.jar") : undefined;
  if (jarPath) fs.writeFileSync(jarPath, "fake JAR");
  const result = await renderPlantUmlDiagrams(html, {
    workspaceRoot, trusted: true, ...(jarPath ? { jarPath } : {}),
    ...hostOf(fakeRunner((call) => exited(svgs[sources.findIndex((source) => call.options.input!.includes(source))]!))),
  });
  return result.diagrams;
};

/**
 * Draws `sources` on one page and reads their ties; undefined when the test is skipped. The drawings
 * are kept in `drawn`, when given.
 */
async function tiesOf(t: TestContext, sources: readonly string[], files: Record<string, string> = {}, theme = "light",
  { byHost, drawn }: { readonly byHost?: ByHost; readonly drawn?: string[] } = {}): Promise<Ties[] | undefined> {
  const written = sources.map((source) => (source.startsWith("```") ? source : fenced(source)));
  // In the workspace for a diagram that shows a file, answered by the page's host for an include.
  const opened = await openPreviewPage(written.join("\n\n"), files, theme, undefined, "plantuml",
    { beforeLoad: answerIncludes(files), ...(byHost ? { hostDrawings: byHostOf(sources, byHost) } : {}) });
  if (!opened) {
    assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start");
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
  t.after(opened.close);
  await opened.page.waitForFunction((count) => document.querySelectorAll(".myst-plantuml-diagram[data-render-state]").length === count,
    sources.length, { timeout: 4 * TIMEOUT_MS });
  drawn?.push(...await opened.page.evaluate(() => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-plantuml-diagram img"),
    (image) => decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)))));
  await opened.page.evaluate(await probeScript());
  return opened.page.evaluate(() => (globalThis as unknown as { __ties(): Ties[] }).__ties());
}

/** A sample, what is drawn that is no element of it, and what it lists that the drawing cannot tell. */
type Sample = readonly [name: string, source: string, unused?: readonly string[], untied?: readonly string[]];

async function expectTies(t: TestContext, samples: readonly Sample[], files: Record<string, string> = {}, theme = "light"): Promise<void> {
  const ties = await tiesOf(t, samples.map(([, source]) => source), files, theme);
  if (!ties) return;
  const got = samples.map(([name], index) => {
    const { state, listed, untied, unused, wrong } = ties[index]!;
    return { name, state, lists: listed > 0, untied: untied.sort(), unused: unused.sort(), wrong };
  });
  assert.deepEqual(got, samples.map(([name, , unused = [], untied = []]) =>
    ({ name, state: "rendered", lists: true, untied: [...untied].sort(), unused: [...unused].sort(), wrong: [] })));
}

const SAMPLES: readonly Sample[] = [
  ["sequence", uml(
    "' Alice -> Nobody: a comment", "title Sequence", "participant \"Control room\" as CR", "actor User as \"The user\"",
    "participant Vehicle order 3 #99FF99", "box \"Fleet\" #pink", "  database DB <<store>>", "end box", "box #LightBlue",
    "  collections C", "end box", "box", "  queue Q", "end box", "boundary Bd", "control Ct", "entity En", "User -> CR: release route",
    "CR --> User", "Vehicle <- CR : back", "CR ->> \"Alice B\" ++ #gold: async", "return done", "alt ok",
    "  CR -[#red]> Vehicle: inside", "else not", "  CR x-- Vehicle: lost", "end", "activate Early", "== later ==", "...",
    "note over CR, Vehicle : a note", "note right of CR", "  User -> Nobody : in a note", "end note",
    "ref over CR, Other : elsewhere", "CR -> CR : self"), ["arrow done", "subgraph "]],
  ["sequence outside", uml("[-> A : in", "A ->] : out", "?-> A", "A -> A : self", "[o-> A : o", "A ->o] : p", "A ->? : lost")],
  ["sequence numbered", uml("autonumber", "A -> B : one", "B --> A : **two**", "A -> B", "loop twice", "A -> B : [[http://x.invalid three]]",
    "end", "A -> B : <U+00E9> four\\nfive", "mainframe Frame", "title A title", "header H", "footer F", "legend", "L", "end legend")],
  ["class", uml(
    "skinparam class {", "  BackgroundColor white", "}", "hide empty members", "left to right direction", "class Document {",
    "  +title: String", "  {static} count()", "}", "class \"Long name\" as L <<entity>> #red", "abstract class Base<T>",
    "enum Colour", "interface Shape", "Document \"1\" *-- \"many\" Diagram : contains", "Base <|-- Document",
    "Shape <|.. Base #line:red : does", "Colour -[#blue,dashed]down-> Shape", "Diagram o-- Late", "class Late {}",
    "package \"Some Group\" {", "  class Inner extends Outer implements Shape", "}", "namespace N.sub {", "  class Deep", "}",
    "Late : +field", "Élève --> \"é(x)\" : accent", "note on link", "  on the link", "end note", "note top of Colour : noted"),
  ["node N"]],
  ["state", lines(
    "@startuml machine", "[*] --> First", "state \"Long\" as s1 : it waits", "First --> s1 : go", "state Active {",
    "  [*] -> Running", "  Running -up-> Paused", "  --", "  state Other", "}", "s1 --> [*] : done", "s1 : text", "Active --> First",
    "Active[H] --> s1", "@enduml")],
  ["component", uml(
    "actor User", ":Admin: as ad", "[First step] as fc", "[Other part]", "(Pay)", "usecase \"Refund it\" as R",
    "component C {", "  [Deep]", "}", "node N {", "}", "database D", "cloud \"The cloud\" {", "}", "() \"An interface\" as I",
    "interface J", "User --> (Pay)", "fc ..> [Other part] : use", "I - [First step]", "(Pay) .> (R) : <<include>>",
    ":Admin: --> R", "component Big [", "  [Not] --> [This] here", "]", "usecase U as \"two", "lines\"", "frame F {",
    "  agent ag", "}")],
  ["use case", uml(
    "left to right direction", "actor/ \"Business\" as B", ":Clerk:", "usecase/ (Refund)", "(Check the stock) as chk",
    "usecase UC2 as \"Ship order\"", "rectangle Shop {", "  usecase Pay", "}", "B --> (Refund)", ":Clerk: -- chk : does",
    "chk .> Pay : <<extends>>", "Clerk <|-- B")],
  ["deployment", uml(
    "node \"Web server\" as web {", "  artifact app", "  artifact \"War file\" as war", "}", "cloud Internet", "database Store {", "}",
    "queue q", "stack s", "storage st", "folder fo", "card ca", "hexagon hx", "label lb", "person pe", "boundary bo",
    "control co", "entity en", "collections col", "file fi", "agent ag", "package pkg {", "  node inner", "}",
    "Internet --> web : https", "web --> Store", "app -[#red]-> war", "inner ..> q")],
];

/** The PlantUML diagrams of the visual fixtures, but those broken on purpose or refused. */
function fixtureSamples(): Sample[] {
  const folder = path.resolve(ROOT, "test/visual/fixtures");
  return fs.readdirSync(folder).filter((name) => name.endsWith(".md") && !/^(?:49|105)-/u.test(name)).flatMap((name) =>
    [...fs.readFileSync(path.join(folder, name), "utf8").replace(/\r\n/gu, "\n")
      .matchAll(/^(`{3,})\{?(?:plantuml|puml)\}?[^\n]*\n([\s\S]*?)\n\1/gmu)]
      .map((match, index): Sample => [`${name} ${index + 1}`, match[2]!.replace(/^(?::[\w-]+:.*\n)+\n?/u, "")]));
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733 C1: what is listed is what the engine draws, for the samples of every type", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await expectTies(t, SAMPLES);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733 C1: what is listed is what the engine draws, for the visual fixtures", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const samples = fixtureSamples();
  assert.ok(samples.length >= 6, `${samples.length} fixture diagrams`);
  const included = ["plantuml/styles/common.puml", "participants.puml"].map((name, index) =>
    [name, fs.readFileSync(path.join(ROOT, "test/visual/fixtures", index === 0 ? name : `plantuml/styles/${name}`), "utf8")] as const);
  // The participants of the include fixture are declared by its included file: they are not this diagram's.
  const brought = ["box Alice", "box Carol"];
  await expectTies(t, samples.map((sample): Sample => (sample[0].startsWith("51-")
    ? [sample[0], sample[1], brought, ["box box:Alice", "box box:Carol"]] : sample)), Object.fromEntries(included));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733 C8, C23, C27: parallel links pick their own, and what is no element is tied to nothing", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await expectTies(t, [
    ["parallel links", uml("class A", "class B", "A --> B : one", "B --> A : two", "A --> B : three", "A <-- B : four",
      "A \"x1\" --> \"y1\" B", "B \"x2\" --> \"y2\" A")],
    ["parallel transitions", uml("A --> B : x", "B --> A : y", "A -> B : z", "B -up-> A : w", "A --> A : self")],
    ["pseudo states", uml("state c <<choice>>", "state f <<fork>>", "state f2 <<fork>>", "state j <<join>>", "state e <<end>>",
      "[*] --> c", "c --> S1", "f --> S1 : a", "f --> S2 : b", "f --> f2", "f2 --> S3", "S1 --> j", "S2 --> j", "j --> e",
      "note right of c : why"), ["node c", "node e"]],
    ["ports", uml("component C {", "  port p", "  portin pi", "}", "p --> [X]", "[Y] --> pi"), ["node C.p", "node C.pi"]],
    ["interface circles", uml("class foo", "() dec", "bar ()-- foo", "foo --() baz", "foo --() qux", "dec -- foo"),
      ["node circle", "node circle", "node circle"]],
    ["diamond", uml("diamond dm", "class A", "class B", "A --> dm", "dm --> B : out"), ["node dm"]],
    ["namespace", uml("namespace N.sub {", "  class Deep", "}", "class Out", "Out --> N.sub.Deep"), ["node N"]],
    ["notes", uml("class A", "note \"free\" as N1", "N1 .. A", "note right of A : hi", "A -[hidden]-> B"), ["node N1"]],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733: what stands in a frame without a name is picked, the frame is not", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await expectTies(t, [
    ["unnamed frames", uml("package \"G\" {", "  [A]", "}", "cloud {", "  [Example 1]", "  frame #LightBlue {", "    [Inner]", "  }",
      "}", "node <<server>> {", "  [Held]", "}", "database {", "}", "[A] --> [Example 1] : go", "[Inner] --> [Held]"),
    ["node ..", "node .....", "node ..server..", "node .."]],
    ["unnamed package", uml("package {", "  [A]", "}", "[A] --> [B]"), ["node .."]],
    ["frames of one stereotype", uml("node <<s>> {", "  [One]", "}", "node <<s>> {", "  [Two]", "}", "[One] --> [Two]"), ["node ..s.."]],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733: what a stereotype command hides or removes is not picked, the rest is", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const classes = (command: string): string => uml("class A <<x>>", "class B", "class C", command, "A -- B", "B -- C");
  await expectTies(t, [
    ["circle hidden", classes("hide <<x>> circle")],
    ["members shown", classes("show <<x>> members")],
    ["hidden", classes("hide <<x>>"), [], ["box box:A", "arrow link:0"]],
    ["removed", classes("remove <<x>>"), [], ["box box:A", "arrow link:0"]],
    ["sequence", uml("participant A <<x>>", "hide <<x>> stereotype", "A -> A : go")],
    ["named by a note or a ref", uml("A -> B", "note over o : x", "ref over f, \"e f\" : y", "note over e, r", "text", "end note", "ref over g, h", "text", "end ref")],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733 C27: the relation an association class cuts is tied to nothing", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await expectTies(t, [
    ["association", uml("class A", "class B", "class C", "A -- B", "(A, B) .. C"), ["arrow ", "arrow ", "arrow "]],
  ]);
});

/** What the included files of `INCLUDE_SAMPLES` hold. */
const INCLUDE_FILES = {
  "foo.puml": "class Foo",
  "later.puml": "' one\n' two\nclass Foo",
  "same.puml": "' one\nclass Foo",
  "below.puml": "' one\n' two\nclass Foo",
  "macro.puml": "!define MK class Foo",
  "message.puml": "' one\nA -> B : other",
  "link.puml": "A --> B : from include",
};

/** Each row of the table of SwRS-MDOKFSTUDIO-REVIEW-089 S6, and what else an include or a definition makes. */
const INCLUDE_SAMPLES: readonly Sample[] = [
  ["include first", uml("!include foo.puml", "Foo --> Bar"), ["node Foo"], ["box box:Foo"]],
  ["include then declared", uml("!include foo.puml", "class Foo", "class Bar"), ["node Foo"], ["box box:Foo"]],
  ["macro of an included file", uml("!include macro.puml", "MK", "Foo --> Bar"), ["node Foo"], ["box box:Foo"]],
  ["declared before an include", uml("class Foo", "!include later.puml", "Foo --> Bar")],
  ["named before an include", uml("Foo --> Bar", "!include later.puml")],
  ["same line", uml("class Foo", "!include same.puml", "Foo --> Bar"), ["node Foo"], ["box box:Foo"]],
  ["one line more in the included file", uml("class Foo", "!include below.puml", "Foo --> Bar")],
  ["included message of the same ends", uml("!include message.puml", "A -> B : mine"), ["arrow other", ...["box A", "box B"]],
    ["box box:A", "box box:B"]],
  ["included link of the same ends", uml("!include link.puml", "class A", "class B", "A --> B : mine"),
    ["arrow from include", "arrow mine", "node A", "node B"], ["arrow link:0", "box box:A", "box box:B"]],
  ["definitions", uml("!$name = \"Var\"", "!define SHORT Long", "!procedure $make($x)", "class $x", "!endprocedure", "class Written",
    "class $name", "class SHORT", "$make(Called)", "Written --> Other : plain", "Written --> SHORT"),
    ["arrow ", "node Called", "node Long", "node Var"]],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 733 C6, C21, C28: what an include or a definition may have made is tied to nothing", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await expectTies(t, INCLUDE_SAMPLES, INCLUDE_FILES);
});

/** The drawings of the built-in engine, returned by each of `programs`, are tied as on the built-in engine's page. */
async function expectSameByHost(t: TestContext, sources: readonly string[], files: Record<string, string>,
  programs: readonly ByHost["program"][]): Promise<void> {
  const svgs: string[] = [];
  const builtin = await tiesOf(t, sources, files, "light", { drawn: svgs });
  if (!builtin) return;
  assert.equal(svgs.length, sources.length);
  for (const program of programs) {
    assert.deepEqual(await tiesOf(t, sources, files, "light", { byHost: { program, svgs } }), builtin, program);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 763 C2: with an include, a drawing of a JAR or of a plantuml command is tied as one of the built-in engine",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    await expectSameByHost(t, INCLUDE_SAMPLES.map(([, source]) => source), INCLUDE_FILES, ["jar", "command"]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733 C7: the lines stay right behind blank lines, options, a second page or block, a theme and a scale", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const body = ["title Shown", "scale 1.5", "A -> B : hi", "B --> A : ho"];
  const samples: Sample[] = [
    ["blank lines", lines("```plantuml", "", "", "@startuml", "", ...body, "", "@enduml", "", "```")],
    ["directive with options", lines("```{plantuml}", ":caption: A caption", ":name: seq-1", "", "@startuml", ...body, "@enduml", "```")],
    ["theme", uml("!theme cerulean", ...body)],
    ["two blocks", lines("@startuml", ...body, "@enduml", "@startuml", "C -> D : second", "@enduml")],
    // The engine draws on the first page the head of a participant of a later page (CR 763: it is listed).
    ["a new page", uml("A -> B : one", "newpage", "B -> C : two")],
    ["class with a theme", uml("!theme plain", "scale 2", "class A", "class B", "A --> B : hi")],
  ];
  await expectTies(t, samples);
  await expectTies(t, samples, {}, "dark");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733 C7: a drawing of another type than the one listed ties nothing", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  // The procedure declares a class, so the engine draws a class diagram of what is listed as messages.
  const ties = await tiesOf(t, [uml("!procedure $make()", "class K", "!endprocedure", "$make()", "A -> B : x", "B -> C : y")]);
  if (!ties) return;
  assert.deepEqual(ties[0]!.wrong, []);
  assert.ok(ties[0]!.listed > 0);
  assert.equal(ties[0]!.untied.length, ties[0]!.listed, JSON.stringify(ties[0]));
});

/** Twelve messages: a diagram of ten lines or more, that the engine reads first as the type it drew last. */
const arrows = (label: string): string[] => Array.from({ length: 12 }, (_, index) => `A${index} -> B${index} : ${label}${index}`);

// @tests_req SwRS-MDOKFSTUDIO-DIAG-006#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C6: a sequence diagram drawn after a diagram of another type is drawn and tied as alone", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await expectTies(t, [
    ["class", uml("class Z", "class Y", "Z --> Y")],
    ["sequence after a class diagram", uml(...arrows("m"))],
    ["state", uml("[*] --> First", "First --> [*]")],
    ["sequence after a state diagram", uml(...arrows("n"))],
    ["component", uml("[One] --> [Two]")],
    ["sequence after a component diagram", uml(...arrows("o"))],
  ]);
  const ties = await tiesOf(t, [uml("class Z", "class Y", "Z --> Y"), uml("participant X", "!include arrows.puml")],
    { "arrows.puml": lines(...arrows("p")) });
  if (ties) assert.deepEqual([ties[1]!.listed, ties[1]!.untied, ties[1]!.wrong], [1, [], []]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C8: a link of a branch is not tied where something else may have drawn it", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const classes = ["class A", "class B"];
  const branch = (condition: 0 | 1, link = "A --> B"): string[] => [`!if ${condition}`, link, "!endif"];
  const files = { "link.puml": "A --> B", "same.puml": "' 0\n' 1\n' 2\n' 3\nA --> B : x", "other.puml": "class C" };
  const drawnOnly = ["arrow "];
  const notTied = ["arrow link:0"];
  await expectTies(t, [
    ["false, drawn by a definition", uml("!define MK A --> B", ...classes, ...branch(0), "MK"), drawnOnly, notTied],
    ["false, drawn by a procedure", uml("!procedure $mk()", "A --> B", "!endprocedure", ...classes, ...branch(0), "$mk()"),
      drawnOnly, notTied],
    ["false, drawn by an include", uml(...classes, ...branch(0), "!include link.puml"), drawnOnly, notTied],
    ["false, drawn by an include on the same line", uml(...classes, ...branch(0, "A --> B : x"), "!include same.puml"),
      ["arrow x"], notTied],
    // The engine writes no line on a link: a true branch is offered only where nothing but the lines draws.
    ["true", uml(...classes, ...branch(1, "A --> B : y"))],
    ["true, with an include", uml(...classes, ...branch(1, "A --> B : z"), "!include other.puml"), ["arrow z", "node C"], notTied],
    ["one false, one outside", uml(...classes, ...branch(0, "A --> B : w"), "A --> B : w"), ["arrow w"], ["arrow link:0", "arrow link:1"]],
  ], files);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C9: a message of a false branch that an included file draws on the same line is not tied", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await expectTies(t, [
    ["drawn by the included file", uml("!include message.puml", "!if 0", "A -> B : x", "!endif"),
      ["arrow x", "box A", "box B"], ["arrow message:0", "box box:A", "box box:B"]],
    ["a true branch", uml("!if 1", "A -> B : y", "!endif")],
  ], { "message.puml": "\n\n\nA -> B : x" });
});

const LATER = uml("participant A", "A -> B : one", "newpage", "participant \"Seen\" as C", "C -> E : two", "activate F",
  "ref over G : elsewhere", "note over H : noted");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C12, C14: the participants of the later pages are tied, and the frames of the first", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  // The engine also draws the frame of a later page there: it is read, not offered.
  await expectTies(t, [
    ["later pages", LATER],
    ["a frame on each page", uml("box \"One\"", "participant A", "end box", "A -> A : go", "newpage", "box \"Two\"",
      "participant B", "end box", "B -> A : back"), ["subgraph Two"]],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C8, C9, C12: a drawing of a JAR is tied for branches and later pages as one of the built-in engine",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    await expectSameByHost(t, [
      uml("class A", "class B", "!if 0", "A --> B : x", "!endif", "!include same.puml"),
      uml("class A", "class B", "!if 1", "A --> B : y", "!endif"),
      uml("class A", "class B", "!if 0", "A --> B : w", "!endif", "A --> B : w"),
      uml("!include message.puml", "!if 0", "A -> B : x", "!endif"),
      LATER,
    ], { "same.puml": "' 0\n' 1\n' 2\n' 3\nA --> B : x", "message.puml": "\n\n\nA -> B : x" }, ["jar"]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C6, C8, C12: the same in .puml files", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const shown = (file: string): string => `\`\`\`{uml} ${file}\n\`\`\``;
  await expectTies(t, [
    ["class", shown("class.puml")],
    ["sequence after a class diagram", shown("arrows.puml")],
    ["a link of a false branch", shown("branch.puml"), ["arrow "], ["arrow link:0"]],
    ["later pages", shown("later.puml")],
  ], {
    "class.puml": uml("class Z", "class Y", "Z --> Y"),
    "arrows.puml": uml(...arrows("q")),
    "branch.puml": uml("!define MK A --> B", "class A", "class B", "!if 0", "A --> B", "!endif", "MK"),
    "later.puml": LATER,
  });
});
