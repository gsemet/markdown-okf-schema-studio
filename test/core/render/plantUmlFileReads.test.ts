import assert from "node:assert/strict";
import { once } from "node:events";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import { findEscapingPlantUmlInclude } from "../../../src/core/render/plantUmlIncludes";
import { renderPlantUmlDiagrams } from "../../../src/core/render/plantUmlRenderer";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { EVALUATE, type FileReadCase, FILE_READ_CASES, FURTHER_CASES, GUARD_CASE, LINKED_CASE } from "./plantUmlFileReadCases";
import { fakeRunner, hostOf } from "./plantUmlFakes";

/** The last one is how restricted reads refuse a name by their own rules. */
const REFUSAL = /outside the workspace folder|is computed and cannot be checked|could not be checked|could not be read/u;
const INSIDE = ["inside.puml", "inside.svg", "inside.css", "inside.json", "inside.png", "sub/inside.puml", "sub/inside.json", "sub/inside.png"];
const OUTSIDE_FILES = ["outside.puml", "outside.svg", "outside.css", "outside.json", "outside.png", "outside.skin"];
const INCLUDED = "included.puml";

/** A whole diagram stays as written; lines are put in one. */
const diagramOf = (input: string): string => (/[@\\]start/u.test(input) ? input : `@startuml\n${input}\n@enduml`);

/** `<parent>/ws` is the workspace and `<parent>` holds the files a diagram must not read. */
async function withWorkspace(testCase: FileReadCase, run: (root: string) => Promise<void>): Promise<void> {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "markdown-okf-file-read-")));
  const root = path.join(parent, "ws");
  const write = (file: string, text: string): void => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  try {
    for (const name of INSIDE) {
      write(path.join(root, name), "A -> B\n");
    }
    for (const name of OUTSIDE_FILES) {
      write(path.join(parent, name), "A -> B\n");
    }
    for (const [name, text] of Object.entries(testCase.files ?? {})) {
      write(path.join(root, name), text);
    }
    await run(root);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
}

interface Variant {
  readonly label: string;
  readonly source: string;
  readonly included?: string;
}

/** The inputs as diagrams, and as included files unless the case says otherwise. */
function variantsOf(testCase: FileReadCase, inputs: readonly string[]): Variant[] {
  return inputs.flatMap((input, index) => {
    const label = `${testCase.id} #${index + 1}`;
    const variants: Variant[] = [{ label: `${label} as a diagram`, source: diagramOf(input) }];
    if (testCase.includedAs !== "nowhere") {
      const source = diagramOf(`!include ${INCLUDED}`);
      if (testCase.includedAs !== "diagram") {
        variants.push({ label: `${label} as an included file`, source, included: input });
      }
      variants.push({ label: `${label} as an included diagram`, source, included: diagramOf(input) });
    }
    return variants;
  });
}

/** The refusal of each variant, as a diagram of the workspace and with restricted reads. */
async function refusalsOf(root: string, variants: readonly Variant[]): Promise<Array<[string, string | undefined]>> {
  const found: Array<[string, string | undefined]> = [];
  for (const { label, source, included } of variants) {
    if (included !== undefined) {
      fs.writeFileSync(path.join(root, INCLUDED), included);
    }
    for (const restricted of [false, true]) {
      const refusal = await findEscapingPlantUmlInclude(createNodeFileSystem(), source, root, restricted);
      found.push([`${label}${restricted ? ", restricted reads" : ""}`, refusal]);
    }
  }
  return found;
}

async function checkCase(testCase: FileReadCase, root: string): Promise<void> {
  const refused = await refusalsOf(root, variantsOf(testCase, testCase.refused));
  assert.deepEqual(refused.filter(([, refusal]) => !REFUSAL.test(refusal ?? "")).map(([label]) => label), [], "not refused");
  const accepted = await refusalsOf(root, variantsOf(testCase, testCase.accepted));
  assert.deepEqual(accepted.filter(([, refusal]) => refusal !== undefined), [], "refused although harmless");
  const precaution = await refusalsOf(root, variantsOf(testCase, testCase.precaution ?? []));
  assert.deepEqual(precaution.filter(([, refusal]) => !REFUSAL.test(refusal ?? "")).map(([label]) => label), [], "precaution");
}

/** No process starts for a refused diagram. */
async function checkNoProcess(testCase: FileReadCase, root: string): Promise<void> {
  const runner = fakeRunner();
  for (const input of testCase.refused) {
    const text = diagramOf(input).replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
    const result = await renderPlantUmlDiagrams(`<div class="myst-plantuml-diagram" data-line="3">${text}</div>`, {
      workspaceRoot: root,
      trusted: true,
      ...hostOf(runner),
    });
    assert.equal(result.diagrams[0]?.status, "error", testCase.id);
    assert.equal(runner.calls.length, 0, `${testCase.id} started a process`);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
for (const testCase of [...FILE_READ_CASES, ...FURTHER_CASES, GUARD_CASE]) {
  test(`the file-read check: ${testCase.id}`, async () => {
    await withWorkspace(testCase, async (root) => {
      await checkCase(testCase, root);
      await checkNoProcess(testCase, root);
    });
  });
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test(`the file-read check: ${LINKED_CASE.id}`, async () => {
  await withWorkspace(LINKED_CASE, async (root) => {
    // A junction needs no rights on Windows; other platforms make a symbolic link.
    fs.symlinkSync(root, path.join(root, "up"), "junction");
    await checkCase(LINKED_CASE, root);
    await checkNoProcess(LINKED_CASE, root);
  });
});

const SIZE = 20_000;
/* Long enough that a cost growing with the square of a line is several times the limit. */
const LONG = 100_000;
const times = (piece: string): string => piece.repeat(SIZE);
const lines = (line: (index: number) => string, count = SIZE): string => Array.from({ length: count }, (_, index) => line(index)).join("\n");

const HOSTILE: readonly string[] = [
  times("data:image/png;spm "),
  `${times("data:image/png;spm ")}..`,
  times("%load_json("),
  times(`${EVALUATE}(`),
  times("%call_user_func("),
  times("%set_variable_value("),
  times("<img:a "),
  times("/'"),
  times("$"),
  times("%"),
  times(":"),
  `!include ${times("../")}inside.puml`,
  `!include ${times("a/")}inside.puml`,
  `!include a/../${times("a/")}`,
  `!theme ${times("x from ")}`,
  `!theme ${times("\u0130")} from themes`,
  `!theme \u0128\u0128\u0128\u0128 from ${times("a/")}`,
  lines(() => "!theme \u0128\u0128\u0128\u0128 from themes"),
  lines((index) => `!theme \u0130${index} from themes`, SIZE / 100),
  `<style ${times("x=")}>`,
  `sprite $a ${times("a ")}`,
  `!procedure p(${times("$a,")}$z)\n!include inside.puml\n!endprocedure`,
  lines(() => "!if 1"),
  lines(() => "!procedure p($a)"),
  lines(() => "!endif"),
  lines((index) => `!define w${index} x`),
  `${lines((index) => `!define w${index} w${index + 1}`, 2000)}\n!include w0`,
  `${lines((index) => `!define w${index} ${"w".concat(String(index + 1), " ").repeat(20)}`, 200)}\n!include w0`,
  `!$x = "a"\n${lines(() => "!$x = $x")}`,
  `!define a x\n${lines(() => "<img:a>")}`,
  lines(() => "!include inside.puml"),
  lines((index) => `!define w${index} x\n!include inside.puml`, 2000),
  lines(() => "@startuml"),
  lines(() => "A -> B : text \\"),
  `@pause\n${times("<a>")}@unpause`,
  `@pause\n${times(">a")}@unpause`,
  `@pause\n${times("@unpause")}`,
  lines(() => "@pause\n# @unpause", SIZE / 2),
  lines(() => "@@@format x"),
  lines(() => "---"),
  `!$x = ${times("[")}`,
  `!$x = [\n${lines(() => "1,")}`,
  lines((index) => `!startsub A\nx${index}\n!endsub`, SIZE / 4),
  `!startsub A\n${lines(() => "a")}\n!endsub\n${lines(() => "!includesub A", 300)}`,
  "!startsub A\n!includesub A\n!endsub\n!includesub A",
  `!procedure p()\n${times("/' ")}${times("'/")}\n!endprocedure`,
  `!define a x\n${times("##a")}`,
  `!define a x\n${times("a\\n<img:a>")}`,
  times("%a("),
  times("%a()"),
  `{{\n${lines(() => "skin a")}`,
  lines(() => "é : a/b", SIZE / 4),
  `${lines((index) => `!define w${index} a\n!if 1\n!define w${index} b\n!endif`, 7)}\n${lines(() => "footer w0 w1 w2 w3 w4 w5 w6 a/b", SIZE / 4)}`,
  times("%set_variable_value(\"$\" + "),
  times("%set_variable_value(\"$\" + $x, 1) "),
  lines((index) => `%set_variable_value("$q${index}" + "a", 1)`),
  `%set_variable_value("$"${times(' + "a"')}, 1)`,
  lines((index) => `!$v${index} = "$" + "a"`),
  `!if ${times("a")}`,
  `!if ${times("a ")}`,
  `# ${times("\ue03c")}`,
  `# ${times("\ue03cimg:")}`,
  `${times("\u0001")}!include inside.puml`,
  `!while $go\n${lines((index) => `!define w${index} w${index + 1}`, SIZE / 4)}\n${lines((index) => `!include w${index}/x`, SIZE / 4)}\n!endwhile`,
  `!while $go\n${lines((index) => `!define v${index % 6} ${`v${index % 6 + 1} `.repeat(20)}${index}`, 48)}\n${lines(() => "A -> B : v0 v1 v2", SIZE / 8)}\n!endwhile`,
  `!function w()${" \t".repeat(LONG / 2)}x`,
  `<style a=${" ".repeat(LONG)}x`,
  `!theme x from ${"/".repeat(LONG)}y`,
];

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("the file-read check: hostile lines and texts stay fast", async () => {
  await withWorkspace({ id: "speed", refused: [], accepted: [] }, async (root) => {
    const worker = new Worker(path.join(__dirname, "plantUmlFileReadTimer.js"), { workerData: { root, sources: HOSTILE.map(diagramOf) } });
    const messages: unknown[] = [];
    worker.on("message", (message: unknown) => messages.push(message));
    const [code] = await once(worker, "exit");
    assert.deepEqual({ messages, code }, { messages: ["done"], code: 0 }, "the timing did not finish");
  });
});

/** Ordinary diagrams with procedures, variables, loops, conditions and the standard library. */
const ORDINARY: readonly string[] = [
  "!procedure $node($name, $kind=\"node\")\n$kind \"$name\"\n!endprocedure\n$node(\"a\")\n$node(\"b\", \"cloud\")",
  "!function $double($value)\n!return $value * 2\n!endfunction\nA -> B : $double(2)",
  "!$count = 0\n!while $count < 3\nA -> B : step $count\n!$count = $count + 1\n!endwhile",
  "!$items = [\"a\", \"b\"]\n!foreach $item in $items\n[$item]\n!endfor",
  "!define ACTOR actor\n!ifdef ACTOR\nACTOR Bob\n!else\nparticipant Bob\n!endif",
  "!include <C4/C4_Container>\nPerson(user, \"User\", \"Reads the documents\")",
  "!include <awslib/AWSCommon>\n!include <awslib/Compute/Lambda>\nLambda(fn, \"Function\", \"\")",
  "!theme plain\nskinparam monochrome true\n:User: --> (Read <&star> the page)",
  "!include sub/inside.puml\n!include inside.puml\nA -> B : <img:inside.png>",
  "title 100% of the cost: $5\nA -> B : rate = 50%\nnote right : see ../docs and <b>bold</b>",
  "<style>\nnode { BackgroundColor #fff }\n</style>\n[a] --> [b]",
  "---\ntitle: a page\n---\nA -> B : see a/b",
  "!startsub BASIC\nA -> B : read\n!endsub\nB -> C\n!includesub BASIC",
  "!$page = {\n  \"name\": \"a\",\n  \"tags\": [\"x\", \"y\"]\n}\ntitle $page.name\n!include inside.puml",
  "note right\n{{\nA -> B : inner\n}}\nend note\nA -> B : first\\nsecond\\tthird",
  "!define Équipe actor\nÉquipe \"Élève n°1\" as É1\nÉ1 -> Été : déjà lu 100 % / 5 €\n!include sub/inside.puml",
  "title 図の例 \u{1f600}\n!include inside.puml\n[部品] --> [表] : ../docs <img:sub/inside.png>",
  "!if %true()\n!define NODE node\n!else\n!define NODE cloud\n!endif\nNODE a/b\n@enduml\n\n@startuml\nA -> B",
  "!unquoted procedure SHOW($a, $b = \"x (y)\")\nrectangle $a as $b\n!endprocedure\nSHOW(one, two)\n!function $f($x) return \"<b>\" + $x\nA -> B : $f(1)",
  "!procedure $show($text)\nnote over A : $text\n!endprocedure\nA -> B\n$show(\"%date() and %upper('x')\")",
];

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("the file-read check: ordinary diagrams are drawn", async () => {
  await withWorkspace({ id: "ordinary", refused: [], accepted: [] }, async (root) => {
    const variants = variantsOf({ id: "ordinary", refused: [], accepted: ORDINARY, includedAs: "diagram" }, ORDINARY);
    const found = await refusalsOf(root, variants);
    assert.deepEqual(found.filter(([, refusal]) => refusal !== undefined), []);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("the file-read check: a diagram nested too deeply is not checked", async () => {
  await withWorkspace({ id: "depth", refused: [], accepted: [] }, async (root) => {
    const source = diagramOf(`${"!if 1\n".repeat(100)}A -> B\n${"!endif\n".repeat(100)}`);
    const refusal = await findEscapingPlantUmlInclude(createNodeFileSystem(), source, root, false);
    assert.match(refusal ?? "", /could not be checked/u);
  });
});
