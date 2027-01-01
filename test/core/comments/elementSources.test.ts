/**
 * The elements of a Mermaid sequence, class, state and ER diagram (CR 731): each written form is
 * listed with its id or ends, its stored text and its positions, what is never an element is not, and
 * a thread on an element finds it again as a flowchart element is found.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { DiagramElement, ElementKind } from "../../../src/core/comments/diagramSource";
import type { DiagramTarget } from "../../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { readDiagram } from "../../../src/core/comments/readDiagram";

const lines = (...all: string[]): string => all.join("\n");

/** One element as `kind id-or-ends name "text" start-end`. */
const shown = ({ element, id, from, to, name, text, start, end }: DiagramElement): string =>
  `${element} ${from === undefined ? id ?? "-" : `${from}>${to}`} ${name} ${JSON.stringify(text)} ${start.line}:${start.column}-${end.line}:${end.column}`;

const listed = (source: string): string[] | undefined => readDiagram(source)?.elements.map(shown);

const SEQUENCE = lines(
  "---",
  "title: Front matter",
  "---",
  "sequenceDiagram",
  "  %% A->>Nobody: a comment",
  "  autonumber",
  "  participant A as Alice",
  "  actor Bob",
  "  box Aqua Group one",
  "    participant C",
  "  end",
  "  box transparent",
  "    participant D",
  "  end",
  "  A->>Bob: Hello",
  "  Bob-->>A: Hi; A->>A: self 🎉",
  "  alt some case",
  "    C-x D: no",
  "  end",
  "  Note over A,Bob: a note",
  "  A->E:",
  "  activate E",
  "  deactivate E",
  "  create participant F",
  "  A->>F: make",
  "  destroy F",
  "  F->>A: bye",
  "  link A: Site @ https://example.invalid",
  "  participant G@{ \"type\": \"database\", \"alias\": \"Store\" }",
  "  box Named",
  "    participant H",
  "  end",
);

const CLASSES = lines(
  "classDiagram",
  "  note \"a note\"",
  "  namespace Shapes {",
  "    class Square[\"A square\"]",
  "    class Circle",
  "  }",
  "  namespace A.B {",
  "    class X~T~",
  "  }",
  "  Animal \"1\" <|-- \"*\" Dog : is a",
  "  bar ()-- foo",
  "  foo2 --() bar2",
  "  Dog : +bark()",
  "  Dog --> Animal",
  "  note for Dog \"woof\"",
  "  `Back tick` .. Square",
  "  class Empty {",
  "    +int size",
  "  }",
  "  <<interface>> Empty",
);

const STATES = lines(
  "stateDiagram-v2",
  "  direction LR",
  "  [*] --> Still",
  "  Still --> [*]",
  "  W : Waiting",
  "  state \"Long name\" as L",
  "  state Comp {",
  "    [*] --> Inner : go",
  "    --",
  "    Other",
  "  }",
  "  state C <<choice>>",
  "  state F <<fork>>",
  "  Still --> C",
  "  C --> F",
  "  state Alone",
  "  note right of W : hi",
  "  note left of L",
  "    two lines",
  "  end note",
  "  W --> L:::loud",
  "  classDef loud fill:#f00",
  "  state J <<join>>",
  "  C --> J",
);

const ENTITIES = lines(
  "erDiagram",
  "  CUSTOMER ||--o{ ORDER : places",
  "  p[Person] { string name PK \"a } brace\" }",
  "  \"Two words\" }o..|| p : \"\"",
  "  subgraph G1 [\"Group one\"]",
  "    A1",
  "  end",
  "  subgraph \"Quoted title\"",
  "    B1 one or zero to many(1) B2 : x",
  "  end",
  "  u one to one v : y",
  "  u u--o{ v : md",
  "  style A1 fill:#f00",
  "  class A1,B1 loud",
);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 731 C2: the elements of a sequence diagram", () => {
  assert.deepEqual(listed(SEQUENCE), [
    "box A A \"as Alice\" 7:17-7:24",
    "box Bob Bob \"Bob\" 8:9-8:11",
    "subgraph - box:1 \"Aqua Group one\" 9:7-9:20",
    "box C C \"C\" 10:17-10:17",
    "box D D \"D\" 13:17-13:17",
    "arrow A>Bob m:A>Bob \": Hello\" 15:10-15:16",
    "arrow Bob>A m:Bob>A \": Hi\" 16:11-16:14",
    "arrow A>A m:A>A \": self 🎉\" 16:22-16:29",
    "arrow C>D m:C>D \": no\" 18:10-18:13",
    "arrow A>E m:A>E \"->\" 21:4-21:5",
    "box E E \"E\" 21:6-21:6",
    "box F F \"F\" 24:22-24:22",
    "arrow A>F m:A>F \": make\" 25:8-25:13",
    "arrow F>A m:F>A \": bye\" 27:8-27:12",
    "box G G \"@{ \\\"type\\\": \\\"database\\\", \\\"alias\\\": \\\"Store\\\" }\" 29:16-29:56",
    "subgraph - box:3 \"Named\" 30:7-30:11",
    "box H H \"H\" 31:17-31:17",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 731 C2: the elements of a class diagram", () => {
  assert.deepEqual(listed(CLASSES), [
    "subgraph Shapes Shapes \"Shapes\" 3:13-3:18",
    "box Square Square \"[\\\"A square\\\"]\" 4:17-4:28",
    "box Circle Circle \"Circle\" 5:11-5:16",
    "subgraph A.B A.B \"A.B\" 7:13-7:15",
    "box X X \"X\" 8:11-8:11",
    "box Animal Animal \"Animal\" 10:3-10:8",
    "box Dog Dog \"Dog\" 10:23-10:25",
    "arrow Animal>Dog id_Animal_Dog_1 \": is a\" 10:27-10:32",
    "arrow bar>foo id_interface0_foo_2 \"()--\" 11:7-11:10",
    "box foo foo \"foo\" 11:12-11:14",
    "box foo2 foo2 \"foo2\" 12:3-12:6",
    "arrow foo2>bar2 id_foo2_interface1_3 \"--()\" 12:8-12:11",
    "arrow Dog>Animal id_Dog_Animal_4 \"-->\" 14:7-14:9",
    "box Back tick Back tick \"Back tick\" 16:4-16:12",
    "arrow Back tick>Square id_Back tick_Square_5 \"..\" 16:15-16:16",
    "box Empty Empty \"Empty\" 17:9-17:13",
  ]);
  assert.ok(listed(`${CLASSES}\n  class bar`)!.some((one) => one.startsWith("box bar bar ")),
    "a name declared as a class too has a box");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 731 C2: the elements of a state diagram", () => {
  assert.deepEqual(listed(STATES), [
    "arrow [*]>Still edge0 \"-->\" 3:7-3:9",
    "box Still Still \"Still\" 3:11-3:15",
    "arrow Still>[*] edge1 \"-->\" 4:9-4:11",
    "box W W \": Waiting\" 5:5-5:13",
    "box L L \"\\\"Long name\\\"\" 6:9-6:19",
    "subgraph Comp Comp \"Comp\" 7:9-7:12",
    "box Inner Inner \"Inner\" 8:13-8:17",
    "arrow [*]>Inner edge2 \": go\" 8:19-8:22",
    "box Other Other \"Other\" 10:5-10:9",
    "arrow Still>C edge3 \"-->\" 14:9-14:11",
    "arrow C>F edge4 \"-->\" 15:5-15:7",
    "arrow W>L edge7 \"-->\" 21:5-21:7",
    "arrow C>J edge8 \"-->\" 24:5-24:7",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 731 C2: the elements of an ER diagram", () => {
  assert.deepEqual(listed(ENTITIES), [
    "box CUSTOMER CUSTOMER \"CUSTOMER\" 2:3-2:10",
    "box ORDER ORDER \"ORDER\" 2:19-2:23",
    "arrow CUSTOMER>ORDER id_CUSTOMER_ORDER_0 \": places\" 2:25-2:32",
    "box p p \"[Person]\" 3:4-3:11",
    "box Two words Two words \"Two words\" 4:4-4:12",
    "arrow Two words>p id_Two words_p_1 \"}o..||\" 4:15-4:20",
    "subgraph G1 G1 \"[\\\"Group one\\\"]\" 5:15-5:27",
    "box A1 A1 \"A1\" 6:5-6:6",
    "subgraph Quoted title Quoted title \"Quoted title\" 8:13-8:24",
    "box B1 B1 \"B1\" 9:5-9:6",
    "box B2 B2 \"B2\" 9:31-9:32",
    "arrow B1>B2 id_B1_B2_2 \": x\" 9:34-9:36",
    "box u u \"u\" 11:3-11:3",
    "box v v \"v\" 11:16-11:16",
    "arrow u>v id_u_v_3 \": y\" 11:18-11:20",
    "arrow u>v id_u_v_4 \": md\" 12:13-12:16",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 731 C2: the `#` and `;` of a `#word;` entity end nothing, and a label keeps it as written", () => {
  for (const [source, labels] of [
    ["sequenceDiagram\n  A->>B: a #35; b", [": a #35; b"]],
    ["classDiagram\n  Duck --> Goose : a #35; b\n  class Zed", [": a #35; b"]],
    ["stateDiagram-v2\n  A --> B : a #35; b\n  state \"f #35; g\" as D", [": a #35; b"]],
    ["erDiagram\n  A ||--o{ B : \"a #35; b\"\n  C ||--o{ D : x#35;\n  E[\"p #35; q\"]", [": \"a #35; b\"", ": x#35;"]],
  ] as const) {
    const arrows = readDiagram(source)?.elements.filter(({ element }) => element === "arrow");
    assert.deepEqual(arrows?.map(({ text }) => text), labels, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 731 C2: a source that cannot be read, and another diagram type, give no element", () => {
  for (const source of [
    "sequenceDiagram\n  A->>B",
    "sequenceDiagram\n  alt x\n    A->>B: y",
    "classDiagram\n  class A {",
    "classDiagram\n  A <|-- ",
    "stateDiagram-v2\n  state X {\n    a --> b",
    "stateDiagram-v2\n  }",
    "stateDiagram-v2\n  state P {\n    --> b\n  }",
    "erDiagram\n  A ||--o{ B",
    "erDiagram\n  subgraph s\n  A",
    "pie\n  \"a\" : 1",
    "gantt\n  title T",
    "mindmap\n  root",
    "",
  ]) assert.equal(readDiagram(source), undefined, JSON.stringify(source));
});

/**
 * Where a statement ends, across lines: a source, and the elements the locked Mermaid draws for it
 * (CR 731, inspection round 1).
 */
const ACROSS: ReadonlyArray<[what: string, source: string, drawn: string[]]> = [
  ["a participant named `as` after a bare declaration",
    lines("sequenceDiagram", "  participant X", "  as->>X: hi"), ["arrow m:as>X", "box X", "box as"]],
  ["a participant `as-b` after a bare actor",
    lines("sequenceDiagram", "  actor X", "  as-b->>X: hi"), ["arrow m:as-b>X", "box X", "box as-b"]],
  ["a participant named `as` after a creation",
    lines("sequenceDiagram", "  X->>X: a", "  create participant Y", "  as->>Y: hi"),
    ["arrow m:X>X", "arrow m:as>Y", "box X", "box Y", "box as"]],
  ["a state direction whose value begins the next line",
    lines("stateDiagram-v2", "  A --> B", "  A --> C : change direction", "  Btn --> A", "  B --> D"),
    ["arrow edge0", "arrow edge1", "box A", "box B", "box D"]],
  ["the same inside a composite state, a blank line between",
    lines("stateDiagram-v2", "  state P {", "    A --> B : change direction", "", "    lr --> A", "    B --> D", "  }"),
    ["arrow edge0", "box B", "box D", "subgraph P"]],
  ["a transition whose arrow stands on the next line of a composite state",
    lines("stateDiagram-v2", "  state P {", "    A", "    --> B", "  }"),
    ["arrow edge0", "box A", "box B", "subgraph P"]],
  ["state styles whose names and values stand on two lines",
    lines("stateDiagram-v2", "  A --> B", "  style A", "  fill:#f00", "  style A,", "  B fill:#f00", "  classDef loud",
      "  fill:#f00", "  B --> C"),
    ["arrow edge0", "arrow edge1", "box A", "box B", "box C"]],
  ["a state class list that continues on the next line, or starts after a blank one",
    lines("stateDiagram-v2", "  A --> B", "  class A,", "  B loud", "  class", "", "  A loud", "  B --> C"),
    ["arrow edge0", "arrow edge1", "box A", "box B", "box C"]],
  ["a state note whose colon stands on the next line",
    lines("stateDiagram-v2", "  A --> B", "  note right of A", "  : one line", "  B --> C", "  note left of B",
      "    text", "  end note"),
    ["arrow edge0", "arrow edge2", "box A", "box B", "box C"]],
  ["a class direction whose value begins the next line",
    lines("classDiagram", "  A --> B : the direction", "  TB <|-- Other", "  C --> D"),
    ["arrow id_C_D_1", "box C", "box D"]],
  ["an ER direction whose value begins the next line, in either case",
    lines("erDiagram", "  A ||--o{ B : direction", "  lr ||--o{ C : x", "  D ||--o{ E : y"),
    ["arrow id_D_E_0", "box D", "box E"]],
  ["a flowchart direction whose value begins the next line",
    lines("flowchart TD", "  A --> direction", "  LR --> B", "  C --> D"), ["arrow L_C_D_0", "box C", "box D"]],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
for (const [what, source, drawn] of ACROSS) {
  test(`CR 731 C2: a statement ends where Mermaid ends it: ${what}`, () => {
    assert.deepEqual(readDiagram(source)?.elements.map(({ element, name }) => `${element} ${name}`).sort(), drawn, source);
  });
}

const ID = "t_9c8d7e6f";
const COMMENT = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Why?" };

/** The target that names the element of `source` shown as `wanted` starts. */
function targetOf(source: string, wanted: string): DiagramTarget {
  const element = readDiagram(source)!.elements.find((one) => shown(one).startsWith(wanted));
  assert.ok(element, `no element ${wanted}`);
  const { element: kind, id, from, to, start, end, text } = element;
  return {
    kind: "diagram", diagram: 1, element: kind,
    ...(id === undefined ? {} : { id }), ...(from === undefined ? {} : { from, to }),
    start, end, text,
  };
}

/** What a thread on the element `wanted` of `before` finds once the diagram reads `after`. */
async function found(before: string, wanted: string, after: string): Promise<string | undefined> {
  const block = serializeThreadBlock(ID, false, [COMMENT], "\n", targetOf(before, wanted));
  const source = `# T\n\n${markerText(ID, "start")}\n\n\`\`\`mermaid\n${after}\n\`\`\`\n\n${markerText(ID, "end")}\n\n${block}\n`;
  const [thread] = (await readThreadSource(source)).threads;
  assert.equal(thread!.reason, undefined, "the thread stays anchored");
  assert.deepEqual(thread!.target, targetOf(before, wanted), "the stored target is unchanged");
  return thread!.element && shown(thread!.element);
}

interface Kinds {
  type: string;
  source: string;
  /** A box, its relabelled form and what it finds then. */
  relabel: [wanted: string, from: string, to: string, then: string];
  /** A labelled arrow whose end is renamed, and a bare one. */
  end: [wanted: string, from: string, to: string, then: string | undefined];
  bare: [wanted: string, from: string, to: string];
}

const FINDS: readonly Kinds[] = [
  {
    type: "sequence",
    source: lines("sequenceDiagram", "  participant A as Alice", "  A->>B: Hello", "  B->>C:", "  C->>A: Bye"),
    relabel: ["box A ", "as Alice", "as Ann", "box A A \"as Ann\" 2:17-2:22"],
    end: ["arrow A>B ", "A->>B:", "A->>Z:", "arrow A>Z m:A>Z \": Hello\" 3:8-3:14"],
    bare: ["arrow B>C ", "B->>C:", "B->>Z:"],
  },
  {
    type: "class",
    source: lines("classDiagram", "  class A[\"One\"]", "  A --> B : owns", "  B --> C"),
    relabel: ["box A ", "\"One\"", "\"Two\"", "box A A \"[\\\"Two\\\"]\" 2:10-2:16"],
    end: ["arrow A>B ", "A --> B :", "A --> Z :", "arrow A>Z id_A_Z_1 \": owns\" 3:11-3:16"],
    bare: ["arrow B>C ", "B --> C", "B --> Z"],
  },
  {
    type: "state",
    source: lines("stateDiagram-v2", "  A : One", "  A --> B : go", "  B --> C"),
    relabel: ["box A ", ": One", ": Two", "box A A \": Two\" 2:5-2:9"],
    end: ["arrow A>B ", "A --> B :", "A --> Z :", "arrow A>Z edge0 \": go\" 3:11-3:14"],
    bare: ["arrow B>C ", "B --> C", "B --> Z"],
  },
  {
    type: "ER",
    source: lines("erDiagram", "  A[First]", "  A ||--o{ B : has", "  B ||--o{ C : \"\""),
    relabel: ["box A ", "[First]", "[Other]", "box A A \"[Other]\" 2:4-2:10"],
    end: ["arrow A>B ", "A ||--o{ B", "A ||--o{ Z", "arrow A>Z id_A_Z_0 \": has\" 3:14-3:18"],
    bare: ["arrow B>C ", "B ||--o{ C", "B ||--o{ Z"],
  },
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S5
for (const { type, source, relabel: [box, was, is, then], end, bare } of FINDS) {
  test(`CR 731 C3: a ${type} element is found again, or not`, async () => {
    assert.equal(await found(source, box, source.replace(was, is)), then, "a relabelled box, by its id");
    assert.equal(await found(source, end[0], source.replace(end[1], end[2])), end[3], "a labelled arrow, by its label");
    assert.equal(await found(source, bare[0], source.replace(bare[1], bare[2])), undefined, "a bare link names no arrow");
    assert.equal(await found(source, box, source.split("\n")[0]!), undefined, "a deleted element");
    assert.equal(await found(source, box, "pie\n  \"a\" : 1"), undefined, "another diagram");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S3
test("CR 731 C3: messages between the same two participants", async () => {
  const one = lines("sequenceDiagram", "  A->>B: Hello");
  assert.equal(await found(one, "arrow", one.replace("Hello", "Good day")),
    "arrow A>B m:A>B \": Good day\" 2:8-2:17", "a reworded lone message");
  const twice = lines("sequenceDiagram", "  A->>B: Ping", "  B->>A: Pong", "  A->>B: Ping");
  const last = "arrow A>B m:A>B#2 ";
  assert.equal(await found(twice, last, twice), "arrow A>B m:A>B#2 \": Ping\" 4:8-4:13", "the nearest of the same text");
  assert.equal(await found(twice, last, twice.replace(/Ping/g, "Call")), undefined, "several, none with the text");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S2
test("CR 731 C3: a group is found by its id, or by its title when it has none", async () => {
  const kinds: ReadonlyArray<[source: string, was: string, is: string]> = [
    [lines("sequenceDiagram", "  box Team", "    participant A", "  end"), "  box", "  participant Z\n  box"],
    [lines("classDiagram", "  namespace N {", "    class A", "  }"), "  namespace", "  class Z\n  namespace"],
    [lines("stateDiagram-v2", "  state P {", "    a", "  }"), "  state", "  z\n  state"],
    [lines("erDiagram", "  subgraph G [\"T\"]", "    A", "  end"), "  subgraph", "  Z\n  subgraph"],
  ];
  for (const [source, was, is] of kinds) {
    const element: ElementKind = "subgraph";
    const moved = await found(source, element, source.replace(was, is));
    assert.ok(moved?.startsWith(element) && moved.includes(" 3:"), `${source}: ${moved}`);
  }
});

/**
 * An element whose id is renamed everywhere: its kind, the id before and after, and what a thread on
 * it then finds, by the stored text when that text is apart from the id.
 */
const RENAMED: ReadonlyArray<[what: string, source: string, wanted: string, id: [was: string, is: string], then: string | undefined]> = [
  ["a participant with an alias", lines("sequenceDiagram", "  participant P as Alice", "  P->>B: Hello"),
    "box P ", ["P", "Q"], "box Q Q \"as Alice\" 2:17-2:24"],
  ["a bare participant", lines("sequenceDiagram", "  participant P", "  P->>B: Hello"), "box P ", ["P", "Q"], undefined],
  ["a titled sequence box, which has no id", lines("sequenceDiagram", "  box Team", "    participant P", "  end"),
    "subgraph ", ["Team", "Crew"], undefined],
  ["a labelled class", lines("classDiagram", "  class P[\"One\"]", "  P --> B"), "box P ", ["P", "Q"],
    "box Q Q \"[\\\"One\\\"]\" 2:10-2:16"],
  ["a bare class", lines("classDiagram", "  class P", "  P --> B"), "box P ", ["P", "Q"], undefined],
  ["a labelled namespace", lines("classDiagram", "  namespace P[\"Title\"] {", "    class A", "  }"), "subgraph ", ["P", "Q"],
    "subgraph Q Q \"[\\\"Title\\\"]\" 2:14-2:22"],
  ["a bare namespace", lines("classDiagram", "  namespace P {", "    class A", "  }"), "subgraph ", ["P", "Q"], undefined],
  ["a described state", lines("stateDiagram-v2", "  P : One", "  P --> B"), "box P ", ["P", "Q"],
    "box Q Q \": One\" 2:5-2:9"],
  ["a bare state", lines("stateDiagram-v2", "  P --> B"), "box P ", ["P", "Q"], undefined],
  ["a titled composite state", lines("stateDiagram-v2", "  state \"Title\" as P {", "    a", "  }"), "subgraph ", ["P", "Q"],
    "subgraph Q Q \"\\\"Title\\\"\" 2:9-2:15"],
  ["a bare composite state", lines("stateDiagram-v2", "  state P {", "    a", "  }"), "subgraph ", ["P", "Q"], undefined],
  ["a labelled entity", lines("erDiagram", "  P[First]", "  P ||--o{ B : has"), "box P ", ["P", "Q"],
    "box Q Q \"[First]\" 2:4-2:10"],
  ["a bare entity", lines("erDiagram", "  P ||--o{ B : has"), "box P ", ["P", "Q"], undefined],
  ["a titled ER subgraph", lines("erDiagram", "  subgraph P [\"Title\"]", "    A", "  end"), "subgraph ", ["P", "Q"],
    "subgraph Q Q \"[\\\"Title\\\"]\" 2:14-2:22"],
  ["a bare ER subgraph", lines("erDiagram", "  subgraph P", "    A", "  end"), "subgraph ", ["P", "Q"], undefined],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S5
for (const [what, source, wanted, [was, is], then] of RENAMED) {
  test(`CR 731 C3: a renamed id, ${what}`, async () => {
    assert.equal(await found(source, wanted, source.replace(new RegExp(`\\b${was}\\b`, "g"), is)), then, source);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S8
test("CR 765: a byte order mark above a frontmatter leaves the elements and their lines as without it", () => {
  const flowchart = lines("---", "title: Flow", "---", "flowchart LR", "  A[Stored] -->|sends| B");
  for (const source of [flowchart, SEQUENCE, lines("", "  ---", "  title: Indented", "  ---", "  flowchart LR", "  A --> B")]) {
    assert.ok(listed(source)?.length, source);
    assert.deepEqual(listed(`\uFEFF${source}`), listed(source), source);
  }
});
