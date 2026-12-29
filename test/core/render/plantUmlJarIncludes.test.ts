import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { findEscapingPlantUmlInclude } from "../../../src/core/render/plantUmlIncludes";
import { renderPlantUmlDiagrams } from "../../../src/core/render/plantUmlRenderer";
import { fakeRunner, hostOf } from "./plantUmlFakes";
import { needsSymlinks } from "../../shared/symlinks";
import { withinAsync } from "../../shared/hostileInputs";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";

interface Fixture {
  parent: string;
  root: string;
  sibling: string;
}

/** `<parent>/ws` is the workspace; `<parent>/ws-secret` shares its name prefix. */
function createFixture(): Fixture {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "markdown-okf-jar-include-")));
  const root = path.join(parent, "ws");
  const sibling = path.join(parent, "ws-secret");
  fs.mkdirSync(path.join(root, "sub"), { recursive: true });
  fs.mkdirSync(sibling);
  fs.writeFileSync(path.join(root, "inside.puml"), "A -> B\n");
  fs.writeFileSync(path.join(sibling, "secret.puml"), "S -> T\n");
  fs.writeFileSync(path.join(parent, "outside.puml"), "O -> P\n");
  return { parent, root, sibling };
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S1
test("includes inside the workspace folder are accepted", async () => {
  const { parent, root } = createFixture();
  try {
    const source = [
      "@startuml",
      "!include inside.puml",
      "!include ./sub/../inside.puml",
      "!include_once \"inside.puml\"",
      `!include ${path.join(root, "inside.puml")}`,
      "!include missing.puml",
      "!include <C4/C4_Context>",
      "!include https://example.test/x.puml",
      "@enduml",
    ].join("\n");
    assert.equal(await findEscapingPlantUmlInclude(createNodeFileSystem(), source, root), undefined);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S1
test("an include that leaves the workspace through parent segments is refused", async () => {
  const { parent, root } = createFixture();
  try {
    for (const line of [
      "!include ../outside.puml",
      "!include sub/../../outside.puml",
      "!includesub ../outside.puml!PART",
      "!include_many \"../ws-secret/secret.puml\"",
    ]) {
      const refusal = await findEscapingPlantUmlInclude(createNodeFileSystem(), `@startuml\n${line}\n@enduml`, root);
      assert.match(refusal ?? "", /outside the workspace folder/u, line);
    }
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S1
test("an absolute path into a sibling folder sharing the workspace name prefix is refused", async () => {
  const { parent, root, sibling } = createFixture();
  try {
    const refusal = await findEscapingPlantUmlInclude(createNodeFileSystem(),
      `@startuml\n!include ${path.join(sibling, "secret.puml")}\n@enduml`,
      root,
    );
    assert.match(refusal ?? "", /outside the workspace folder/u);
    assert.match(
      await findEscapingPlantUmlInclude(createNodeFileSystem(), `!include ${path.join(parent, "outside.puml")}`, root) ?? "",
      /outside/u,
    );
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S1
test("a symlink inside the workspace that points out of it is refused", needsSymlinks, async () => {
  const { parent, root, sibling } = createFixture();
  try {
    fs.symlinkSync(sibling, path.join(root, "link"));
    assert.match(
      await findEscapingPlantUmlInclude(createNodeFileSystem(), "!include link/secret.puml", root) ?? "",
      /outside the workspace folder/u,
    );
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S1
test("a nested include and a computed include path are checked too", async () => {
  const { parent, root } = createFixture();
  try {
    fs.writeFileSync(path.join(root, "sub", "nested.puml"), "!include ../../outside.puml\n");
    assert.match(
      await findEscapingPlantUmlInclude(createNodeFileSystem(), "!include sub/nested.puml", root) ?? "",
      /outside the workspace folder/u,
    );
    assert.match(await findEscapingPlantUmlInclude(createNodeFileSystem(), "!include $path", root) ?? "", /computed/u);
    assert.match(await findEscapingPlantUmlInclude(createNodeFileSystem(), "!include %getenv(\"HOME\")", root) ?? "", /computed/u);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S1
test("a diagram whose include leaves the workspace shows a message and starts no process", async () => {
  const { parent, root, sibling } = createFixture();
  const runner = fakeRunner();
  try {
    const html = (source: string): string =>
      `<div class="myst-plantuml-diagram" data-line="3">${source}</div>`;
    const bad = await renderPlantUmlDiagrams(
      html(`@startuml\n!include ${path.join(sibling, "secret.puml")}\n@enduml`),
      { workspaceRoot: root, trusted: true, ...hostOf(runner) },
    );
    assert.equal(bad.diagrams[0]?.status, "error");
    assert.match(bad.diagrams[0]?.message ?? "", /outside the workspace folder/u);
    assert.match(bad.diagnostics[0]?.message ?? "", /outside the workspace folder/u);
    const climb = await renderPlantUmlDiagrams(
      html("@startuml\n!include ../outside.puml\n@enduml"),
      { workspaceRoot: root, trusted: true, ...hostOf(runner) },
    );
    assert.equal(climb.diagrams[0]?.status, "error");
    assert.equal(runner.calls.length, 0);
    const good = await renderPlantUmlDiagrams(
      html("@startuml\n!include inside.puml\n@enduml"),
      { workspaceRoot: root, trusted: true, ...hostOf(runner) },
    );
    assert.equal(good.diagrams[0]?.status, "rendered");
    assert.equal(runner.calls.length, 1);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

const OUTSIDE = /outside the workspace folder/u;
const COMPUTED = /is computed and cannot be checked/u;
const UNCHECKED = /could not be checked \(too many, too deep or too large\); the diagram was not drawn\./u;

async function refusalOf(source: string, root: string, restrictedReads?: boolean): Promise<string | undefined> {
  return restrictedReads === undefined
    ? findEscapingPlantUmlInclude(createNodeFileSystem(), source, root)
    : findEscapingPlantUmlInclude(createNodeFileSystem(), source, root, restrictedReads);
}

/** Runs `run` with a fixture whose `sub/` folder holds `lib.puml`, `inside.json` and `inside.png`. */
async function withFixture(run: (fixture: Fixture) => Promise<void>): Promise<void> {
  const fixture = createFixture();
  try {
    for (const name of ["lib.puml", "inside.json", "inside.png"]) {
      fs.writeFileSync(path.join(fixture.root, "sub", name), "x\n");
    }
    fs.writeFileSync(path.join(fixture.parent, "outside.json"), "{}");
    fs.writeFileSync(path.join(fixture.parent, "outside.png"), "x");
    await run(fixture);
  } finally {
    fs.rmSync(fixture.parent, { recursive: true, force: true });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an include behind a block comment, a line continuation or a lone CR is checked, inside or outside", async () => {
  await withFixture(async ({ root }) => {
    assert.match(await refusalOf("@startuml\n/' note '/ !include ../outside.puml\n@enduml", root) ?? "", OUTSIDE, "block comment, one line");
    assert.match(await refusalOf("@startuml\n/' a\nb '/ !include ../outside.puml\n@enduml", root) ?? "", OUTSIDE, "block comment, several lines");
    assert.match(await refusalOf("@startuml\n!include inside\\\n/../../outside.puml\n@enduml", root) ?? "", OUTSIDE, "continuation");
    assert.match(await refusalOf("@startuml\r!include ../outside.puml\r@enduml", root) ?? "", OUTSIDE, "lone CR");
    assert.equal(await refusalOf("@startuml\n/' note '/ !include inside.puml\n@enduml", root), undefined);
    assert.equal(await refusalOf("@startuml\r!include inside.puml\r@enduml", root), undefined);
    assert.equal(await refusalOf("/' an unclosed comment\n!include inside.puml", root), undefined, "an unclosed comment hides nothing");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an include name with a # is checked cut at the last ! only", async () => {
  await withFixture(async ({ root }) => {
    assert.match(await refusalOf("!include dummy#1/../../outside.puml", root) ?? "", OUTSIDE);
    assert.match(await refusalOf("!include \"dummy#1/../../outside.puml\"", root) ?? "", OUTSIDE);
    assert.match(await refusalOf("!include dummy?1/../../outside.puml", root) ?? "", OUTSIDE, "a ? stays in the name too");
    assert.equal(await refusalOf("!include dir#1/../inside.puml", root), undefined);
    assert.equal(await refusalOf("!includesub inside.puml!PART", root), undefined);
    assert.match(await refusalOf("!includesub ../outside.puml!PART", root) ?? "", OUTSIDE);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an object-like !define path is replaced in an include, in the same file and in an included file read earlier", async () => {
  await withFixture(async ({ root }) => {
    assert.match(await refusalOf("!define UP ..\n!include UP/outside.puml", root) ?? "", OUTSIDE);
    assert.equal(await refusalOf("!define LIB sub\n!include LIB/lib.puml", root), undefined);
    assert.equal(await refusalOf("!define LIB sub\n!define FILE lib.puml\n!include LIB/FILE", root), undefined, "two words");
    assert.match(await refusalOf("!define A ..\n!define B A\n!include B/outside.puml", root) ?? "", OUTSIDE, "a definition that holds a definition");
    assert.equal(await refusalOf("!include UP/outside.puml\n!define UP ..", root), undefined, "a definition applies to the lines read after it");

    fs.writeFileSync(path.join(root, "defs.puml"), "!define UP ..\n");
    assert.match(await refusalOf("!include defs.puml\n!include UP/outside.puml", root) ?? "", OUTSIDE, "defined in an included file read earlier");
    fs.writeFileSync(path.join(root, "defs.puml"), "!define LIB sub\n");
    assert.equal(await refusalOf("!include defs.puml\n!include LIB/lib.puml", root), undefined);

    fs.writeFileSync(path.join(root, "child.puml"), "!include UP/outside.puml\n");
    assert.match(await refusalOf("!define UP ..\n!include child.puml", root) ?? "", OUTSIDE, "a definition applies to the files it includes after it");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an include that uses a !define with parameters, a !definelong or a redefined word is refused as computed, even inside", async () => {
  await withFixture(async ({ root }) => {
    assert.match(await refusalOf("!define LIB(x) sub/x\n!include LIB(lib.puml)", root) ?? "", COMPUTED, "parameters");
    assert.match(await refusalOf("!definelong LONG\nsub\n!enddefinelong\n!include LONG/lib.puml", root) ?? "", COMPUTED, "definelong");
    assert.match(await refusalOf("!define A sub\n!define A sub\n!include A/lib.puml", root) ?? "", COMPUTED, "a word defined twice");
    fs.writeFileSync(path.join(root, "defs.puml"), "!define A sub\n");
    assert.match(await refusalOf("!define A sub\n!include defs.puml\n!include A/lib.puml", root) ?? "", COMPUTED, "defined twice in the tree");
    assert.match(await refusalOf("!define A B\n!define B A\n!include A/lib.puml", root) ?? "", COMPUTED, "a macro that does not settle");
    assert.equal(await refusalOf("!define LIB(x) sub/x\n!include sub/lib.puml", root), undefined, "a macro that no include uses");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("%load_json, !theme from and <img:> read files that are checked like an include", async () => {
  await withFixture(async ({ root }) => {
    for (const line of [
      '!$data = %load_json("../outside.json")',
      "!$data = %load_json('../outside.json')",
      '!$data = %load_json( "../outside.json" , {})',
      "!theme minimal from ../themes",
      "Alice -> Bob : <img:../outside.png>",
      "Alice -> Bob : <img:../outside.png{scale=2}>",
      "Alice -> Bob : <img:../outside.png> then <img:sub/inside.png>",
    ]) {
      assert.match(await refusalOf(`@startuml\n${line}\n@enduml`, root) ?? "", OUTSIDE, line);
    }
    for (const line of [
      '!$data = %load_json("sub/inside.json")',
      "!$data = %load_json('missing.json')",
      "!theme minimal",
      "!theme minimal from https://example.test/themes",
      "!theme minimal from <plantuml-themes>",
      "!theme lib from sub/..",
      "Alice -> Bob : <img:sub/inside.png{scale=2}>",
      "Alice -> Bob : <img:https://example.test/x.png>",
    ]) {
      assert.equal(await refusalOf(`@startuml\n${line}\n@enduml`, root), undefined, line);
    }
    for (const line of ['!$data = %load_json($file)', '!$data = %load_json("sub/" + $file)', "Alice -> Bob : <img:$file>"]) {
      assert.match(await refusalOf(line, root) ?? "", COMPUTED, line);
    }
    // A theme file is read further, like an include; a JSON file or an image is not.
    fs.mkdirSync(path.join(root, "themes"));
    fs.writeFileSync(path.join(root, "themes", "puml-theme-mine.puml"), "!include ../../outside.puml\n");
    assert.match(await refusalOf("!theme mine from themes", root) ?? "", OUTSIDE);
    fs.writeFileSync(path.join(root, "themes", "puml-theme-mine.puml"), "!include inside.puml\n");
    assert.equal(await refusalOf("!theme mine from themes", root), undefined);
    fs.writeFileSync(path.join(root, "sub", "inside.json"), "!include ../../outside.puml\n");
    assert.equal(await refusalOf('%load_json("sub/inside.json")', root), undefined, "a JSON file is not read further");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an included file is checked again when a definition changed since it was read", async () => {
  await withFixture(async ({ root }) => {
    fs.writeFileSync(path.join(root, "a.puml"), "!include P/outside.puml\n");
    assert.match(
      await refusalOf("!include a.puml\n!define P ..\n!include a.puml", root) ?? "", OUTSIDE,
      "the word was undefined at the first read, and means the parent folder at the second",
    );
    assert.match(
      await refusalOf("!define P sub\n!include a.puml\n!define P ..\n!include a.puml", root) ?? "", COMPUTED,
      "a word defined again is refused as computed at the second read",
    );
    assert.match(
      await refusalOf("!include a.puml\n!include_once a.puml\n!define P ..\n!include_once a.puml", root) ?? "", OUTSIDE,
      "include_once too",
    );
    fs.writeFileSync(path.join(root, "a.puml"), "!include sub/lib.puml\n");
    assert.equal(await refusalOf("!include a.puml\n!define Q x\n!include a.puml", root), undefined, "an unrelated definition refuses nothing");
    fs.writeFileSync(path.join(root, "a.puml"), "!include b.puml\n");
    fs.writeFileSync(path.join(root, "b.puml"), "!include P/outside.puml\n");
    assert.match(
      await refusalOf("!include a.puml\n!define P ..\n!include a.puml", root) ?? "", OUTSIDE,
      "the file included by the file read again is checked again",
    );
    fs.writeFileSync(path.join(root, "a.puml"), "!include a.puml\n!include sub/lib.puml\n");
    assert.equal(await refusalOf("!include a.puml\n!define Q x\n!include a.puml", root), undefined, "a file that includes itself ends");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a definition inside a block comment is not a definition, and an include inside one is still checked", async () => {
  await withFixture(async ({ root }) => {
    assert.equal(
      await refusalOf("/'\n!define LIB old\n'/\n!define LIB sub\n!include LIB/lib.puml", root), undefined,
      "a commented-out definition followed by the real one",
    );
    assert.equal(
      await refusalOf("/' !define LIB old '/\n!define LIB sub\n!include LIB/lib.puml", root), undefined,
      "on one line",
    );
    assert.equal(
      await refusalOf("/'\n!define LIB old\n!define LIB older\n'/\n!define LIB sub\n!include LIB/lib.puml", root), undefined,
      "several commented-out definitions",
    );
    assert.match(
      await refusalOf("!define LIB sub\n!define LIB sub\n!include LIB/lib.puml", root) ?? "", COMPUTED,
      "two real definitions are still refused",
    );
    assert.match(await refusalOf("/'\n!include ../outside.puml\n'/", root) ?? "", OUTSIDE, "a commented-out escape is still refused");
    assert.match(
      await refusalOf("/'\n!define UP old\n'/\n!define UP ..\n!include UP/outside.puml", root) ?? "", OUTSIDE,
      "the real definition still applies",
    );
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a URL or a scheme name that stays inside passes, and a file: URL is refused as computed", async () => {
  await withFixture(async ({ root }) => {
    for (const line of [
      "Alice -> Bob : <img:data:image/png;base64,AAAA>",
      "Alice -> Bob : <img:data:image/png;base64,AA%2BA>",
      "Alice -> Bob : <img:http://example.test/x.png{scale=2}>",
      "!$data = %load_json(\"https://example.test/x.json\")",
      "!include data:text/plain,hello",
      "!include ftp://example.test/x.puml",
    ]) {
      assert.equal(await refusalOf(line, root), undefined, line);
    }
    for (const line of ["Alice -> Bob : <img:file:///etc/passwd>", "!include file:../outside.puml", "!include FILE:///c:/x.puml"]) {
      assert.match(await refusalOf(line, root) ?? "", COMPUTED, line);
    }
    assert.match(await refusalOf("Alice -> Bob : <img:%name%.png>", root) ?? "", COMPUTED, "a % name is still computed");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a long hostile line is checked in linear time", async () => {
  await withFixture(async ({ root }) => {
    const size = 100_000;
    const lines = [
      "<img:".repeat(size),
      `<img:${" ".repeat(size)}`,
      `<img:${" ".repeat(size)}x`,
      "<img:a".repeat(size),
      `${"<img:".repeat(size)}{x}${" ".repeat(size)}y`,
      `${"<img:".repeat(size)}}`,
      `${"<img:".repeat(size)}{`,
      "%load_json(".repeat(size / 5),
      `%load_json(${" ".repeat(size)}`,
      `%load_json("${"a".repeat(size)}`,
      `!include${" ".repeat(size)}`,
      `!include ${"a".repeat(size)}`,
      `${" ".repeat(size)}!include`,
      `!theme ${"a ".repeat(size)}`,
      `!define ${"a".repeat(size)}`,
      `!define${" ".repeat(size)}a`,
      `/'${"a".repeat(size)}`,
    ];
    for (const line of lines) {
      await withinAsync(1000, () => refusalOf(line, root), `${line.slice(0, 30)}...`);
    }
    // The linear scan reads the same tags as the pattern it replaces.
    assert.match(await refusalOf("<img: ../outside.png >", root) ?? "", OUTSIDE);
    assert.match(await refusalOf("<img:../outside.png {scale=2} >", root) ?? "", OUTSIDE);
    assert.match(await refusalOf("<img:<img:sub/inside.png> <img:../outside.png>", root) ?? "", OUTSIDE, "the tag after a tag");
    assert.equal(await refusalOf("<img:../outside.png", root), undefined, "a tag that does not close names no file");
    assert.equal(await refusalOf("<img:../outside.png{scale=2", root), undefined);
    assert.match(await refusalOf("!include ../outside.puml\u2028", root) ?? "", OUTSIDE, "a line separator does not end a directive's argument");
  });
});

/** A chain of `count` files: `c1.puml` includes `c2.puml`, and so on; the last one includes nothing. */
function writeChain(root: string, count: number): void {
  for (let index = 1; index <= count; index += 1) {
    fs.writeFileSync(path.join(root, `c${index}.puml`), index < count ? `!include c${index + 1}.puml\n` : "A -> B\n");
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("an include tree 9 files deep is refused, one 8 deep is checked whole", async () => {
  await withFixture(async ({ root }) => {
    writeChain(root, 8);
    assert.equal(await refusalOf("!include c1.puml", root), undefined);
    writeChain(root, 9);
    const refusal = await refusalOf("!include c1.puml", root);
    assert.match(refusal ?? "", UNCHECKED);
    assert.match(refusal ?? "", /PlantUML include "c9\.puml"/u, "it names the include it could not read");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("65 distinct included files are refused, 64 are checked, and a file read twice counts once", async () => {
  await withFixture(async ({ root }) => {
    const names = Array.from({ length: 65 }, (_, index) => `f${index + 1}.puml`);
    for (const name of names) {
      fs.writeFileSync(path.join(root, name), "A -> B\n");
    }
    const include = (list: string[]): string => list.map((name) => `!include ${name}`).join("\n");
    assert.equal(await refusalOf(include(names.slice(0, 64)), root), undefined);
    assert.equal(await refusalOf(`${include(names.slice(0, 64))}\n!include f1.puml\n!include_once f2.puml`, root), undefined);
    assert.match(await refusalOf(include(names), root) ?? "", UNCHECKED);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("a file read again after a changed definition counts once against the 64 files, and the scans are bounded", async () => {
  await withFixture(async ({ root }) => {
    fs.writeFileSync(path.join(root, "a.puml"), "!include sub/lib.puml\n");
    const pairs = (count: number): string =>
      Array.from({ length: count }, (_, index) => `!define W${index} x\n!include a.puml`).join("\n");
    assert.equal(await refusalOf(pairs(100), root), undefined);
    assert.match(await refusalOf(pairs(300), root) ?? "", UNCHECKED);
    const names = Array.from({ length: 64 }, (_, index) => `g${index + 1}.puml`);
    for (const name of names) {
      fs.writeFileSync(path.join(root, name), "A -> B\n");
    }
    const source = `${names.map((name) => `!include ${name}`).join("\n")}\n!define Q x\n!include g1.puml`;
    assert.equal(await refusalOf(source, root), undefined, "64 files, one of them read again");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("a file that uses a word before defining it is scanned again on the next include", async () => {
  await withFixture(async ({ root, sibling }) => {
    fs.writeFileSync(path.join(root, "A.puml"), `!include P/secret.puml\n!define P ../${path.basename(sibling)}\n`);
    const refusal = await refusalOf("!include A.puml\n!include A.puml", root);
    assert.match(refusal ?? "", /outside the workspace folder/u);
    assert.match(refusal ?? "", /ws-secret\/secret\.puml/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("the characters scanned in one diagram are capped, and the worst case stays fast", async () => {
  await withFixture(async ({ root }) => {
    fs.writeFileSync(path.join(root, "big.puml"), Buffer.alloc(5 * 1024 * 1024, 0x41));
    const rescans = (count: number): string =>
      Array.from({ length: count }, (_, index) => `!define W${index} x\n!include big.puml`).join("\n");
    assert.equal(await refusalOf(rescans(1), root), undefined, "one 5 MiB scan is under the cap");
    const refusal = await withinAsync(20_000, () => refusalOf(rescans(256), root), "worst case");
    assert.match(refusal ?? "", UNCHECKED, "past the cap the diagram is refused");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("an included file over 5 MiB or one that cannot be read is refused, and a missing one is left to the JAR", async () => {
  await withFixture(async ({ root }) => {
    fs.writeFileSync(path.join(root, "big.puml"), Buffer.alloc(5 * 1024 * 1024 + 1, 0x41));
    fs.writeFileSync(path.join(root, "limit.puml"), Buffer.alloc(5 * 1024 * 1024, 0x41));
    fs.writeFileSync(path.join(root, "locked.puml"), "A -> B\n");
    assert.match(await refusalOf("!include big.puml", root) ?? "", UNCHECKED);
    assert.equal(await refusalOf("!include limit.puml", root), undefined, "a file of exactly 5 MiB is read");
    assert.equal(await refusalOf("!include missing.puml", root), undefined);

    const disk = createNodeFileSystem();
    const unreadable = {
      realpath: (target: string) => disk.realpath(target),
      stat: (target: string) => disk.stat(target),
      readFile: (target: string) => path.basename(target) === "locked.puml"
        ? Promise.reject(new Error("EACCES"))
        : disk.readFile(target),
    };
    assert.match(await findEscapingPlantUmlInclude(unreadable, "!include locked.puml", root) ?? "", UNCHECKED);
    assert.equal(await findEscapingPlantUmlInclude(unreadable, "!include inside.puml", root), undefined);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S3
test("a diagram whose includes cannot all be checked shows the message, reports a warning and starts no process", async () => {
  await withFixture(async ({ root }) => {
    writeChain(root, 9);
    const runner = fakeRunner();
    const result = await renderPlantUmlDiagrams(
      `<div class="myst-plantuml-diagram" data-line="3">@startuml\n!include c1.puml\n@enduml</div>`,
      { workspaceRoot: root, trusted: true, ...hostOf(runner) },
    );
    assert.equal(result.diagrams[0]?.status, "error");
    assert.match(result.diagrams[0]?.message ?? "", UNCHECKED);
    assert.equal(result.diagnostics[0]?.severity, "warning");
    assert.match(result.diagnostics[0]?.message ?? "", UNCHECKED);
    assert.equal(runner.calls.length, 0);
  });
});

/** Runs `run` with the home folder of the process set to `home`, then restores it. */
async function withHome(home: string, run: () => Promise<void>): Promise<void> {
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  try {
    await run();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S4
test("with restricted reads an include in a dot-folder is refused, and the same include is read without them", async () => {
  await withFixture(async ({ parent, root }) => {
    fs.mkdirSync(path.join(root, ".aws"));
    fs.writeFileSync(path.join(root, ".aws", "credentials.puml"), "A -> B\n");
    await withHome(path.join(parent, "elsewhere"), async () => {
      const refusal = await refusalOf("!include .aws/credentials.puml", root, true);
      assert.match(refusal ?? "", /PlantUML file \.aws\/credentials\.puml could not be read\./u, "the wording of the built-in engine");
      assert.equal(await refusalOf("!include .aws/credentials.puml", root), undefined, "no fourth argument: as before");
      assert.equal(await refusalOf("!include .aws/credentials.puml", root, false), undefined);
      assert.equal(await refusalOf("!include inside.puml\n!include sub/lib.puml", root, true), undefined, "a plain include renders");
      assert.match(await refusalOf("!include ../outside.puml", root, true) ?? "", OUTSIDE, "the escape check still applies");
    });
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S4
test("with restricted reads any include is refused when the document's folder is the home folder", async () => {
  await withFixture(async ({ root }) => {
    await withHome(root, async () => {
      assert.match(await refusalOf("!include inside.puml", root, true) ?? "", /PlantUML file inside\.puml could not be read\./u);
      assert.equal(await refusalOf("!include inside.puml", root), undefined, "without restricted reads the home folder is a workspace like another");
      assert.equal(await refusalOf("@startuml\nA -> B\n@enduml", root, true), undefined, "a diagram with no include renders");
    });
  });
});

/** A directive or a tag that reads a file, with the names each target takes in it. */
interface Form {
  readonly line: (name: string) => string;
  readonly inside: string;
  readonly outside: string;
  /** False for a directive glued to its name: a name that starts with a letter would be part of the word. */
  readonly glued?: true;
}

const includeForm = (directive: string): Form => ({
  line: (name) => `${directive} ${name}`, inside: "sub/lib.puml", outside: "../outside.puml",
});
const quotedForm = (directive: string): Form => ({
  line: (name) => `${directive}"${name}"`, inside: "sub/lib.puml", outside: "../outside.puml",
});
const gluedForm = (directive: string): Form => ({
  line: (name) => `${directive}${name}`, inside: "./sub/lib.puml", outside: "../outside.puml", glued: true,
});
const imageForm = (tag: (name: string) => string): Form => ({
  line: (name) => `Alice -> Bob : ${tag(name)}`, inside: "sub/inside.png", outside: "../outside.png",
});

const DIRECTIVES = ["!include", "!includeurl", "!import", "!includesub", "!include_many", "!include_once"];

const FORMS: Form[] = [
  includeForm("!includeurl"),
  ...DIRECTIVES.map(quotedForm),
  ...DIRECTIVES.map(gluedForm),
  imageForm((name) => `<img src=${name}>`),
  imageForm((name) => `<img src="${name}">`),
  imageForm((name) => `<img ${name}>`),
  imageForm((name) => `<img "${name}">`),
  imageForm((name) => `<img  src = "${name}" >`),
  imageForm((name) => `<img src='${name}'>`),
  imageForm((name) => `<IMG SRC=${name}>`),
  imageForm((name) => `<img vspace=3 src=${name}>`),
  imageForm((name) => `<img src="${name}" valign = middle vspace="2">`),
  imageForm((name) => `<img src=${name}{scale=2}>`),
  imageForm((name) => `<img ${name}{scale=2}>`),
  imageForm((name) => `<img:src=${name}>`),
  { line: (name) => `sprite $logo ${name}`, inside: "sub/inside.png", outside: "../outside.png" },
  { line: (name) => `sprite logo ${name}`, inside: "sub/inside.png", outside: "../outside.png" },
  { line: (name) => `  SPRITE $logo ${name}  `, inside: "sub/inside.png", outside: "../outside.png" },
  { line: (name) => `sprite $logo ${name}~icons/a.png`, inside: "sub/inside.png", outside: "../outside.png" },
];

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("the other forms that read a file are checked like an include", async () => {
  await withFixture(async ({ root }) => {
    for (const { line, inside, outside, glued } of FORMS) {
      const check = (name: string) => refusalOf(`@startuml\n${line(name)}\n@enduml`, root);
      assert.match(await check(outside) ?? "", OUTSIDE, line(outside));
      assert.equal(await check(inside), undefined, line(inside));
      assert.match(await check("$file") ?? "", COMPUTED, line("$file"));
      if (!glued) {
        assert.equal(await check("https://example.test/a.png"), undefined, line("https://..."));
        assert.match(await check("file:///etc/passwd") ?? "", COMPUTED, line("file:///etc/passwd"));
      }
    }
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a tag that can be read in two ways is refused when one reading leaves the workspace", async () => {
  await withFixture(async ({ root }) => {
    for (const line of [
      '<img src="a" /../../outside.png>',
      "<img src=sub/a b/../../../outside.png>",
      "<img src=\u201c../outside.png\u201d>",
      "<img::../outside.png>",
      "<img <a/../../outside.png>",
      "<img:<a/../../outside.png>",
      "<img src=../outside.png}>",
      "<img vspace=1 src=../outside.png}>",
      "sprite $logo my pictures/../../outside.png",
      "sprite $logo ../a~b/outside.png~entry",
      "!include <a/../../outside.puml",
      '!$data = %load_json("<a/../../outside.json")',
    ]) {
      assert.match(await refusalOf(line, root) ?? "", OUTSIDE, line);
    }
    assert.match(await refusalOf("!define P src=../outside.png\n<img P>", root) ?? "", OUTSIDE, "a defined word");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a scheme name PlantUML opens as a file is checked as a path", async () => {
  await withFixture(async ({ root }) => {
    const fileForms = [
      "!include NAME", "!includeurl NAME", "!includesub NAME!PART", "!import NAME", "!theme x from NAME",
      '!$data = %load_json("NAME")', "<img:NAME>", "<img NAME>", "<img src=NAME>", "sprite $logo NAME",
    ];
    for (const form of fileForms) {
      const check = (name: string) => refusalOf(form.replace("NAME", name), root);
      for (const name of ["zz:/../../outside", "HTTP://../../../outside", "data:/../../outside"]) {
        assert.match(await check(name) ?? "", OUTSIDE, `${form} ${name}`);
      }
      // An image name that starts with `http:` is a URL for PlantUML, with or without the slashes.
      const singleSlash = await check("http:/../../outside");
      if (form.startsWith("<img")) {
        assert.equal(singleSlash, undefined, `${form} http:/../../outside`);
      } else {
        assert.match(singleSlash ?? "", OUTSIDE, `${form} http:/../../outside`);
      }
      for (const name of ["zz:/x", "http://example.test/x", "https://example.test/x?v=1"]) {
        assert.equal(await check(name), undefined, `${form} ${name}`);
      }
    }
    // `!import` and `sprite` load no URL at all; the other forms load http(s) ones only.
    for (const line of ["!import http://../../outside", "sprite $logo https://../../outside"]) {
      assert.match(await refusalOf(line, root) ?? "", OUTSIDE, line);
    }
    for (const line of [
      "!include https://example.test/a%20b.puml", "<img src=https://example.test/a%20b.png>",
      "<img:data:image/svg+xml;base64,AAAA/../../../x>", "<img data:image/png;spm lib/1>",
      "!theme x from <lib/themes>", "!include ftp://example.test/a%20b.puml", "!import https://example.test/a%20b.puml",
    ]) {
      assert.equal(await refusalOf(line, root), undefined, line);
    }
    assert.match(await refusalOf("!theme x from <a/../../outside", root) ?? "", OUTSIDE, "no standard library");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an image tag that starts inside another one is checked", async () => {
  await withFixture(async ({ root }) => {
    for (const line of [
      "A -> B : ~<img x <img ../outside.png>",
      "A -> B : ~<img:x <img:../outside.png>",
      "A -> B : ~<img a{x <img ../outside.png>}>",
      `${"<img ".repeat(15)}<img ../outside.png>`,
    ]) {
      assert.match(await refusalOf(line, root) ?? "", OUTSIDE, line);
    }
    assert.equal(await refusalOf("~<img x <img sub/inside.png>", root), undefined);
    assert.match(await refusalOf(`${"<img ".repeat(16)}<img ../outside.png>`, root) ?? "", /could not be checked/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an image path with a character hidden by ~ is checked as PlantUML opens it", async () => {
  await withFixture(async ({ root }) => {
    const names = ["a~/b/../../outside.png", "a~/b~/c/../../outside.png", "sub/a~/b/../../../outside.png"];
    const tags = [
      "<img src=NAME>", '<img src="NAME">', "<img NAME>", "<img:NAME>", "<img:NAME{scale=2}>", "<img vspace=1 src=NAME>",
      '<img src=a~"/../../outside.png>', "~<img:NAME>",
    ];
    for (const tag of tags) {
      for (const name of names) {
        const line = `A -> B : ${tag.replace("NAME", name)}`;
        const refusal = await refusalOf(line, root) ?? "";
        assert.match(refusal, OUTSIDE, line);
        assert.doesNotMatch(refusal, /[\uE000-\uF8FF]/u, "the message shows the name as written");
        if (tag.includes("NAME")) {
          assert.ok(refusal.includes(`"${name}"`), `${line}: ${refusal}`);
        }
      }
    }
    assert.match(await refusalOf("= <img:~.~./outside.png>", root) ?? "", OUTSIDE, "a heading drops the ~");
    for (const line of [
      "<img src=a~/b/../sub/inside.png>", "<img:sub/inside~.png>", "~~struck~~ <img:sub/inside.png>",
      "A -> B : ~/../../outside.png is a text", "sprite $logo sub/inside.png~a/b.png", "!import ~/inside.puml",
    ]) {
      assert.equal(await refusalOf(line, root), undefined, line);
    }
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("an include PlantUML opens from the home folder or from the folder it is started in is checked there", async () => {
  await withFixture(async ({ root }) => {
    // A folder of the workspace named `~` does not make the include an inside one.
    fs.mkdirSync(path.join(root, "~"));
    fs.writeFileSync(path.join(root, "~", "x.puml"), "A -> B\n");
    for (const directive of ["!include", "!includeurl", "!include_many", "!include_once", "!includesub"]) {
      for (const name of ["~/x.puml", "~/missing.puml", "~/../x.puml", "::../outside.puml", "::/../outside.puml", "::/etc/x.puml/../../../x"]) {
        const refusal = await refusalOf(`${directive} ${name}`, root) ?? "";
        assert.match(refusal, OUTSIDE, `${directive} ${name}`);
        assert.ok(refusal.includes(`"${name}"`), refusal);
      }
      for (const name of ["::inside.puml", "::/sub/lib.puml", "sub/~/x.puml"]) {
        assert.equal(await refusalOf(`${directive} ${name}`, root), undefined, `${directive} ${name}`);
      }
    }
    assert.match(await refusalOf("!theme x from ~/themes", root) ?? "", OUTSIDE);
    assert.match(await refusalOf("!theme x from ::../themes", root) ?? "", OUTSIDE);
    fs.writeFileSync(path.join(root, "climbs.puml"), "!include ../outside.puml\n");
    fs.writeFileSync(path.join(root, "sub", "opens.puml"), "!include ::climbs.puml\n");
    assert.match(await refusalOf("!include sub/opens.puml", root) ?? "", OUTSIDE, "the file is followed");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a definition read through a name that may open no file does not move a refused path inside", async () => {
  await withFixture(async ({ root }) => {
    fs.writeFileSync(path.join(root, "words.puml"), "!define A sub/sub\n");
    const escape = "!include A/../../outside.puml";
    assert.match(await refusalOf(escape, root) ?? "", OUTSIDE);
    assert.equal(await refusalOf(`!include words.puml\n${escape}`, root), undefined, "a definition that does apply");
    for (const name of ["!includeurl words.puml", '!include"words.puml"', "!include zz:/../words.puml", "!include <x/../words.puml", "!include ::words.puml"]) {
      assert.match(await refusalOf(`${name}\n${escape}`, root) ?? "", OUTSIDE, name);
    }
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a theme named by a variable and a text that quotes %load_json are not refused", async () => {
  await withFixture(async ({ root }) => {
    for (const source of [
      '!$theme = "plain"\n!theme $theme',
      "!define THEME plain\n!theme THEME",
      'A -> B\nnote right: call "%load_json" to read',
      "!procedure $icon($file)\n<img:sub/inside.png>\n!endprocedure",
    ]) {
      assert.equal(await refusalOf(source, root), undefined, source);
    }
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a name that reads no file is not refused", async () => {
  await withFixture(async ({ root }) => {
    for (const line of [
      "!includedef ../outside.puml",
      "!includefoo ../outside.puml",
      "!include_manyfoo ../outside.puml",
      "!includeurlfoo ../outside.puml",
      "<image ../outside.png>",
      "<imgs src=../outside.png>",
      "Write img src=../outside.png in the page",
      "A -> B : src=../outside.png",
      "<img src=../outside.png",
      "<img vspace=3>",
      "<img:https://example.test/x.png?src=../../etc>",
      "sprite $logo jar:../outside.png",
      "sprite $logo [16x16/16z] PO4v2W0H",
      "sprite $logo [16x16/16] {",
      "sprite $logo <svg viewBox=\"0 0 1 1\"></svg>",
      "sprite -> Bob : ../outside.png",
      "note : sprite $logo ../outside.png",
      "!include <C4/C4_Context>",
      "!includeurl <C4/C4_Context>",
    ]) {
      assert.equal(await refusalOf(line, root), undefined, line);
    }
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("with restricted reads in the home folder, a sprite drawn in the diagram is not refused", async () => {
  await withFixture(async ({ root }) => {
    await withHome(root, async () => {
      for (const source of [
        "sprite $a [16x16/16] {\nFF\n}",
        "sprite $a [16x16/16z] {",
        "sprite a {",
        "sprite $a [16x16/16z] PO4v2W0H",
        "sprite $a [16x16/16] { /' drawn '/",
        "sprite $a FFFFFFFF",
        "sprite a a-b_c",
        "sprite $a FFFFFFFF /' drawn '/",
      ]) {
        assert.equal(await refusalOf(source, root, true), undefined, source);
      }
      // PlantUML opens these as files: a path, `[16x16/16]` data with no `z`, a word a `!define`
      // changes, and a comment that does not end the line.
      for (const source of [
        "sprite $a inside.png",
        "sprite $a [16x16/16] FFFF",
        "!define W inside.png\nsprite $a W",
        "sprite $a /' drawn '/ FFFF",
      ]) {
        assert.match(await refusalOf(source, root, true) ?? "", /could not be read|outside the workspace/u, source);
      }
    });
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a standard-library name followed by a block comment on its line is not refused", async () => {
  await withFixture(async ({ root }) => {
    await withHome(root, async () => {
      for (const source of [
        "!include <C4/C4_Context> /' 100% '/",
        "!include <C4/C4_Context> /' lib '/",
        "!include <C4/C4_Context>/' lib '/",
        "!includesub <C4/C4_Context>!PART /' lib! '/",
        "!theme plain from <lib/themes> /' lib '/",
      ]) {
        for (const restricted of [true, false]) {
          assert.equal(await refusalOf(source, root, restricted), undefined, source);
        }
      }
    });
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("a file included with !includeurl is followed into its own includes", async () => {
  await withFixture(async ({ root }) => {
    fs.writeFileSync(path.join(root, "sub", "nested.puml"), "!includeurl ../../outside.puml\n");
    assert.match(await refusalOf("!includeurl sub/nested.puml", root) ?? "", OUTSIDE);
    fs.writeFileSync(path.join(root, "sub", "nested.puml"), "A -> B : <img src=../../outside.png>\n");
    assert.match(await refusalOf("!includeurl sub/nested.puml", root) ?? "", OUTSIDE);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S1
test("a new form that leaves the workspace shows the message and starts no process", async () => {
  await withFixture(async ({ root }) => {
    const runner = fakeRunner();
    const escaped = (line: string) => line.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
    for (const line of FORMS.map((form) => form.line(form.outside))) {
      const result = await renderPlantUmlDiagrams(
        `<div class="myst-plantuml-diagram" data-line="3">@startuml\n${escaped(line)}\n@enduml</div>`,
        { workspaceRoot: root, trusted: true, ...hostOf(runner) },
      );
      assert.equal(result.diagrams[0]?.status, "error", line);
      assert.match(result.diagrams[0]?.message ?? "", OUTSIDE, line);
    }
    assert.equal(runner.calls.length, 0);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-048#S2
test("long hostile lines of the new forms are checked in linear time", async () => {
  await withFixture(async ({ root }) => {
    const size = 100_000;
    const spaces = " ".repeat(size);
    const lines = [
      "<img ".repeat(size),
      `${"<img ".repeat(size)}>`,
      "<img src=".repeat(size),
      `${"<img src=".repeat(size)}>`,
      `<img ${"src=".repeat(size)}>`,
      `<img ${"src".repeat(size)}>`,
      `<img src${spaces}>`,
      `<img src=${spaces}`,
      `<img ${"src=a".repeat(size)}"`,
      `<img ${"vspace=1 ".repeat(size)}/>`,
      `<img ${":".repeat(size)}`,
      `!includeurl${spaces}`,
      `!includeurl${spaces}x`,
      `sprite${spaces}`,
      `sprite a${spaces}<`,
      `sprite a ${"a ".repeat(size)}<`,
      `sprite ${"a".repeat(size)}`,
      "~".repeat(size),
      `<img:${"~/".repeat(size)}>`,
      `<img ${"a~/../".repeat(size)}`,
      "~<img:".repeat(size),
    ];
    for (const line of lines) {
      await withinAsync(1000, () => refusalOf(line, root), `${line.slice(0, 30)}...`);
    }
  });
});
