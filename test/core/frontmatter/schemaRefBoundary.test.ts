/**
 * Schema `$ref` confinement: a reference is read only when its real path is inside the schema
 * folder. An absolute path, a path that leaves the folder and a symbolic link that points outside
 * it each become a reference to the schema root, are never read, and add one warning row.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { parseDocument } from "yaml";

import {
  analyzeFrontmatter,
  resolveSchemaRefs,
  setSchemaFileReaderForTests,
} from "../../../src/core/frontmatter/okfFrontmatter";
import { nodeSchemaFiles } from "../../../src/node-services/schemaFiles";
import { needsSymlinks } from "../../shared/symlinks";

const OUTSIDE_MARKER = "OUTSIDE_SECRET_MARKER";

interface Layout {
  /** The folder that holds the bundle: the files outside the schema folder live here. */
  parent: string;
  bundle: string;
  schemaDir: string;
}

/** `parent/x.yaml` holds the marker; `parent/bundle/_schema` is the schema folder. */
function layout(files: Record<string, string>): Layout {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "okf-schema-ref-")));
  const bundle = path.join(parent, "bundle");
  const all: Record<string, string> = {
    "x.yaml": `type: object\nproperties:\n  ${OUTSIDE_MARKER}: { type: string }\n`,
    "bundle/findings/F-1.md": "---\ntype: finding\nid: F-1\n---\nBody.\n",
    ...files,
  };
  for (const [relative, content] of Object.entries(all)) {
    const target = path.join(parent, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  return { parent, bundle, schemaDir: path.join(bundle, "_schema") };
}

const schemaWith = (ref: string): string =>
  `type: object\nproperties:\n  type: { const: finding }\n  extra:\n    $ref: ${JSON.stringify(ref)}\n`;

function resolved(where: Layout, schemaName = "finding.schema.yaml"): { schema: Record<string, unknown>; refused: string[] } {
  const parsed = parseDocument(fs.readFileSync(path.join(where.schemaDir, schemaName), "utf8")).toJS() as Record<string, unknown>;
  const refused: string[] = [];
  const schema = resolveSchemaRefs(nodeSchemaFiles, parsed, where.schemaDir, new Set(), refused);
  return { schema, refused };
}

function analyze(where: Layout) {
  const filePath = path.join(where.bundle, "findings", "F-1.md");
  return analyzeFrontmatter({
    schemaFiles: nodeSchemaFiles,
    filePath,
    sourceText: fs.readFileSync(filePath, "utf8"),
    stopDir: where.bundle,
    strictAdditionalProperties: false,
  });
}

const warningRows = (where: Layout): string[] =>
  analyze(where).info.filter((issue) => issue.severity === "warning").map((issue) => issue.message);

const refusal = (ref: string): string => `Schema reference "${ref}" leaves the schema folder and was not read.`;

test.afterEach(() => {
  setSchemaFileReaderForTests(undefined);
});

function cleanup(where: Layout): void {
  fs.rmSync(where.parent, { recursive: true, force: true });
}

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("a reference that climbs out of the schema folder is not read: the node is a reference to the schema root and one warning row names it", () => {
  const where = layout({ "bundle/_schema/finding.schema.yaml": schemaWith("../../x.yaml") });
  try {
    const { schema, refused } = resolved(where);
    assert.deepEqual((schema.properties as Record<string, unknown>).extra, { $ref: "#" });
    assert.deepEqual(refused, ["../../x.yaml"]);
    assert.ok(!JSON.stringify(schema).includes(OUTSIDE_MARKER), "the outside file is not inlined");
    assert.deepEqual(warningRows(where), [refusal("../../x.yaml")]);
  } finally {
    cleanup(where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("an absolute reference is refused, with or without an extension, and a missing absolute target too", () => {
  const where = layout({ "bundle/_schema/finding.schema.yaml": schemaWith("placeholder.yaml") });
  try {
    const outside = path.join(where.parent, "x.yaml");
    const cases = [outside, outside.slice(0, -".yaml".length), path.join(where.parent, "missing.yaml")];
    for (const ref of cases) {
      fs.writeFileSync(path.join(where.schemaDir, "finding.schema.yaml"), schemaWith(ref));
      setSchemaFileReaderForTests(undefined);
      const { schema, refused } = resolved(where);
      assert.deepEqual((schema.properties as Record<string, unknown>).extra, { $ref: "#" }, ref);
      assert.deepEqual(refused, [ref]);
      assert.ok(!JSON.stringify(schema).includes(OUTSIDE_MARKER), ref);
      assert.deepEqual(warningRows(where), [refusal(ref)], ref);
    }
  } finally {
    cleanup(where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("a sibling folder whose name starts like the schema folder is outside it", () => {
  const where = layout({
    "bundle/_schema/finding.schema.yaml": schemaWith("../_schema-more/y.yaml"),
    "bundle/_schema-more/y.yaml": `type: object\nproperties:\n  ${OUTSIDE_MARKER}: { type: string }\n`,
  });
  try {
    const { schema, refused } = resolved(where);
    assert.deepEqual((schema.properties as Record<string, unknown>).extra, { $ref: "#" });
    assert.deepEqual(refused, ["../_schema-more/y.yaml"]);
    assert.ok(!JSON.stringify(schema).includes(OUTSIDE_MARKER));
  } finally {
    cleanup(where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("a symbolic link in the schema folder that points outside it is refused, for a file and for a folder", needsSymlinks, () => {
  const where = layout({
    "bundle/_schema/finding.schema.yaml": "type: object\nproperties:\n  type: { const: finding }\n  viaFile:\n    $ref: linked-file.yaml\n  viaFolder:\n    $ref: linked-folder/z.yaml\n",
    "elsewhere/z.yaml": `type: object\nproperties:\n  ${OUTSIDE_MARKER}: { type: string }\n`,
  });
  try {
    fs.symlinkSync(path.join(where.parent, "x.yaml"), path.join(where.schemaDir, "linked-file.yaml"), "file");
    fs.symlinkSync(path.join(where.parent, "elsewhere"), path.join(where.schemaDir, "linked-folder"), "junction");
    const { schema, refused } = resolved(where);
    const properties = schema.properties as Record<string, unknown>;
    assert.deepEqual(properties.viaFile, { $ref: "#" });
    assert.deepEqual(properties.viaFolder, { $ref: "#" });
    assert.deepEqual(refused, ["linked-file.yaml", "linked-folder/z.yaml"]);
    assert.ok(!JSON.stringify(schema).includes(OUTSIDE_MARKER), "the outside files are not inlined");
    assert.deepEqual(warningRows(where), [refusal("linked-file.yaml"), refusal("linked-folder/z.yaml")]);
  } finally {
    cleanup(where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("a symbolic link that stays inside the schema folder is inlined", needsSymlinks, () => {
  const where = layout({
    "bundle/_schema/finding.schema.yaml": schemaWith("alias.yaml"),
    "bundle/_schema/parts/id.yaml": "type: string\ntitle: Identifier\n",
  });
  try {
    fs.symlinkSync(path.join(where.schemaDir, "parts", "id.yaml"), path.join(where.schemaDir, "alias.yaml"), "file");
    const { schema, refused } = resolved(where);
    assert.deepEqual((schema.properties as Record<string, unknown>).extra, { type: "string", title: "Identifier" });
    assert.deepEqual(refused, []);
  } finally {
    cleanup(where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("a reference to a file in a subfolder of the schema folder is inlined, with the extension fallback, and shows no warning", () => {
  const where = layout({
    "bundle/_schema/finding.schema.yaml": schemaWith("parts/id"),
    "bundle/_schema/parts/id.yaml": "type: string\ntitle: Identifier\n",
  });
  try {
    const { schema, refused } = resolved(where);
    assert.deepEqual((schema.properties as Record<string, unknown>).extra, { type: "string", title: "Identifier" });
    assert.deepEqual(refused, []);
    assert.deepEqual(warningRows(where), []);
  } finally {
    cleanup(where);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("a second analysis of the same document still shows the row: the refusal is cached with the resolved schema", () => {
  const where = layout({ "bundle/_schema/finding.schema.yaml": schemaWith("../../x.yaml") });
  try {
    const first = analyze(where);
    const second = analyze(where);
    for (const result of [first, second]) {
      assert.deepEqual(result.info.filter((issue) => issue.severity === "warning").map((issue) => issue.message), [refusal("../../x.yaml")]);
      assert.equal(result.summary.warnings, 1);
    }
  } finally {
    cleanup(where);
  }
});

const extraOf = (schema: Record<string, unknown>): unknown => (schema.properties as Record<string, unknown>).extra;

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S3
test("relative references: a cycle, a key of the file, a second use of a file and a missing file", () => {
  const files = {
    "bundle/_schema/a.schema.yaml": "type: object\nproperties:\n  next:\n    $ref: b.schema.yaml\n",
    "bundle/_schema/b.schema.yaml": "type: object\nproperties:\n  back:\n    $ref: a.schema.yaml\n",
    "bundle/_schema/base.schema.yaml": "defs:\n  type: number\n",
    "bundle/_schema/cycle.schema.yaml": "type: object\nproperties:\n  extra:\n    $ref: a.schema.yaml\n",
    "bundle/_schema/key.schema.yaml": "type: object\nproperties:\n  extra:\n    $ref: base.schema.yaml#defs\n",
    "bundle/_schema/twice.schema.yaml": "type: object\nproperties:\n  a:\n    $ref: base.schema.yaml\n  b:\n    $ref: base.schema.yaml\n",
    "bundle/_schema/missing.schema.yaml": "type: object\nproperties:\n  extra:\n    $ref: nope.yaml\n  other:\n    $ref: nope.yaml#/x\n",
  };
  const where = layout(files);
  try {
    // a.schema.yaml and b.schema.yaml refer to each other: the first copy of each is inlined, the
    // reference back to it stays a reference to the schema root, and the analysis ends.
    assert.deepEqual(extraOf(resolved(where, "cycle.schema.yaml").schema), {
      type: "object",
      properties: { next: { type: "object", properties: { back: { $ref: "#" } } } },
    });
    assert.deepEqual(extraOf(resolved(where, "key.schema.yaml").schema), { type: "number" });
    assert.deepEqual(resolved(where, "twice.schema.yaml").schema.properties, { a: { defs: { type: "number" } }, b: { $ref: "#" } });
    assert.deepEqual(resolved(where, "missing.schema.yaml").schema.properties, { extra: { $ref: "#" }, other: { $ref: "#/x" } });
  } finally {
    cleanup(where);
  }
});

/** A schema folder with `base.yaml` (`files.base`), the schema of the type and a document whose `extra` is `value`. */
function withBase(schema: string, files: Record<string, string>, value = "hello"): Layout {
  return layout({
    "bundle/findings/F-1.md": `---\ntype: finding\nid: F-1\nextra: ${value}\n---\nBody.\n`,
    "bundle/_schema/finding.schema.yaml": schema,
    ...Object.fromEntries(Object.entries(files).map(([name, text]) => [`bundle/_schema/${name}`, text])),
  });
}

/** The schema of the type, as JSON text (which is YAML). */
const finding = (properties: Record<string, unknown>, more: Record<string, unknown> = {}): string =>
  JSON.stringify({ type: "object", properties: { type: { const: "finding" }, ...properties }, ...more });

const schemaFile = (content: Record<string, unknown>): string => JSON.stringify(content);

const propertiesOf = (where: Layout): Record<string, unknown> => resolved(where).schema.properties as Record<string, unknown>;

const errorRows = (result: ReturnType<typeof analyze>): string[] =>
  result.info.filter((issue) => issue.severity === "error").map((issue) => issue.message);

const issuesOf = (result: ReturnType<typeof analyze>, name: string): string[] =>
  result.fields.find((field) => field.name === name)?.issues.map((issue) => issue.message) ?? [];

function withLayout(where: Layout, check: () => void): void {
  try {
    check();
  } finally {
    cleanup(where);
  }
}

const integer = { type: "integer", description: "A count." };
const text = { type: "string" };

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("a reference to a definition of another file gives the field the definition: type, description and check", () => {
  const where = withBase(schemaWith("base.yaml#/$defs/x"), { "base.yaml": schemaFile({ $defs: { x: integer } }) });
  withLayout(where, () => {
    assert.deepEqual(extraOf(resolved(where).schema), integer);
    const result = analyze(where);
    const extra = result.fields.find((field) => field.name === "extra");
    assert.equal(extra?.fieldType, "number");
    assert.deepEqual(extra?.doc, { description: "A count." });
    assert.deepEqual(issuesOf(result, "extra"), ["must be integer"]);
    assert.deepEqual(errorRows(result), []);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("the allowed values and the x-okf-link of a definition of another file work", () => {
  const annotation = { resolution: "document-relative", syntax: "plain" };
  const where = withBase(finding({ extra: { $ref: "base.yaml#/$defs/x" }, state: { $ref: "base.yaml#/$defs/state" } }), {
    "base.yaml": schemaFile({ $defs: { x: { type: "string", "x-okf-link": annotation }, state: { enum: ["open", "done"] } } }),
  });
  withLayout(where, () => {
    const result = analyze(where);
    assert.deepEqual(result.linkResults?.map((link) => [link.fieldPath, link.target, link.status]), [["extra", "hello", "pending"]]);
    assert.deepEqual(result.availableFields?.find((field) => field.name === "state")?.enums, ["open", "done"]);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("several definitions of one file, one twice, and the whole file are all replaced, the whole file first or last", () => {
  const defs = { x: integer, y: text };
  const base = schemaFile({ type: "object", $defs: defs });
  const definitions = { a: { $ref: "base.yaml#/$defs/x" }, b: { $ref: "base.yaml#/$defs/y" }, c: { $ref: "base.yaml#/$defs/x" } };
  const whole = { whole: { $ref: "base.yaml" } };
  for (const properties of [{ ...whole, ...definitions }, { ...definitions, ...whole }]) {
    const where = withBase(finding(properties), { "base.yaml": base });
    fs.writeFileSync(path.join(where.bundle, "findings", "F-1.md"), "---\ntype: finding\na: one\nb: 2\nc: three\nwhole: four\n---\nBody.\n");
    withLayout(where, () => {
      const { a, b, c, whole: all } = propertiesOf(where);
      assert.deepEqual({ a, b, c, whole: all }, { a: integer, b: text, c: integer, whole: { type: "object", $defs: defs } });
      const result = analyze(where);
      assert.deepEqual(["a", "b", "c", "whole"].map((name) => issuesOf(result, name)),
        [["must be integer"], ["must be string"], ["must be integer"], ["must be object"]]);
      assert.deepEqual(errorRows(result), []);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S3
test("a fragment without the leading slash selects the key, for every reference to the file", () => {
  const where = withBase(finding({
    a: { $ref: "base.yaml#$defs/x" },
    b: { $ref: "base.yaml#$defs/y" },
    c: { $ref: "base.yaml#$defs/x" },
    d: { $ref: "base.yaml#/$defs/y" },
  }), { "base.yaml": schemaFile({ $defs: { x: integer, y: text } }) });
  withLayout(where, () => {
    const { a, b, c, d } = propertiesOf(where);
    assert.deepEqual({ a, b, c, d }, { a: integer, b: text, c: integer, d: text });
  });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("~1, ~0 and %20 in the pointer are read as /, ~ and a space", () => {
  const defs = { "a/b": { const: "slash" }, "a~b": { const: "tilde" }, "a b": { const: "space" } };
  const where = withBase(finding({
    slash: { $ref: "base.yaml#/$defs/a~1b" },
    tilde: { $ref: "base.yaml#/$defs/a~0b" },
    space: { $ref: "base.yaml#/$defs/a%20b" },
  }), { "base.yaml": schemaFile({ $defs: defs }) });
  withLayout(where, () => {
    const { slash, tilde, space } = propertiesOf(where);
    assert.deepEqual({ slash, tilde, space }, { slash: defs["a/b"], tilde: defs["a~b"], space: defs["a b"] });
  });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("a definition the file does not have shows one red row: the fields stay listed and no definition of the main schema is used", () => {
  const base = { "base.yaml": schemaFile({ $defs: { y: text } }) };
  const main = { $defs: { nope: text, constructor: text, "%zz": text } };
  for (const ref of ["base.yaml#/$defs/nope", "base.yaml#/$defs/constructor", "base.yaml#/$defs/%zz", "base.yaml#nope", "base.yaml#constructor"]) {
    const where = withBase(finding({ extra: { $ref: ref } }, main), base);
    withLayout(where, () => {
      const result = analyze(where);
      assert.equal(result.schemaFound, true, ref);
      assert.deepEqual(result.fields.map((field) => field.name), ["type", "extra", "id"], ref);
      assert.equal(errorRows(result).length, 1, ref);
      assert.match(errorRows(result)[0], /^Schema validation failed to run: /u, ref);
      assert.deepEqual(issuesOf(result, "extra"), [], ref);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("a definition that leads back to itself, by the file name or by #/, ends: the inner reference is left to the main schema", () => {
  for (const inner of ["base.yaml#/$defs/x", "#/$defs/x"]) {
    const where = withBase(schemaWith("base.yaml#/$defs/x"), {
      "base.yaml": schemaFile({ $defs: { x: { type: "object", properties: { next: { $ref: inner } } } } }),
    });
    withLayout(where, () => {
      assert.deepEqual(extraOf(resolved(where).schema), { type: "object", properties: { next: { $ref: "#/$defs/x" } } }, inner);
      assert.match(errorRows(analyze(where))[0], /^Schema validation failed to run: /u, inner);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("a #/ reference inside another file reads that file, for a definition, for the whole file and through a third file", () => {
  const files = {
    "base.yaml": schemaFile({
      type: "object",
      properties: { inner: { $ref: "#/$defs/y" } },
      $defs: { x: { $ref: "#/$defs/y" }, y: integer, far: { $ref: "third.yaml#/$defs/z" } },
    }),
    "third.yaml": schemaFile({ $defs: { z: { $ref: "#/$defs/y" }, y: { type: "boolean" } } }),
  };
  for (const main of [{}, { $defs: { y: text } }]) {
    const where = withBase(finding({
      extra: { $ref: "base.yaml#/$defs/x" },
      far: { $ref: "base.yaml#/$defs/far" },
      whole: { $ref: "base.yaml" },
    }, main), files);
    withLayout(where, () => {
      const { extra, far, whole } = propertiesOf(where);
      assert.deepEqual(extra, integer);
      assert.deepEqual(far, { type: "boolean" });
      assert.deepEqual((whole as { properties: unknown }).properties, { inner: integer });
      const result = analyze(where);
      assert.deepEqual(issuesOf(result, "extra"), ["must be integer"]);
      assert.deepEqual(errorRows(result), []);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("a #/ reference inside another file that has no such definition shows the red row, even when the main schema has one", () => {
  for (const ref of ["base.yaml#/$defs/x", "base.yaml"]) {
    const where = withBase(finding({ extra: { $ref: ref } }, { $defs: { y: text } }), {
      "base.yaml": schemaFile({ properties: { inner: { $ref: "#/$defs/y" } }, $defs: { x: { $ref: "#/$defs/y" } } }),
    });
    withLayout(where, () => {
      const result = analyze(where);
      assert.equal(errorRows(result).length, 1, ref);
      assert.match(errorRows(result)[0], /^Schema validation failed to run: /u, ref);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S3
test("a #/ reference of the main schema reads the main schema, beside a file with a definition of the same name", () => {
  const where = withBase(finding({ a: { $ref: "#/$defs/x" }, extra: { $ref: "base.yaml#/$defs/x" } }, { $defs: { x: text } }), {
    "base.yaml": schemaFile({ $defs: { x: integer } }),
  }, "2");
  fs.writeFileSync(path.join(where.bundle, "findings", "F-1.md"), "---\ntype: finding\na: 1\nextra: 2\n---\nBody.\n");
  withLayout(where, () => {
    assert.deepEqual(propertiesOf(where).a, { $ref: "#/$defs/x" });
    const result = analyze(where);
    assert.deepEqual(issuesOf(result, "a"), ["must be string"]);
    assert.deepEqual(issuesOf(result, "extra"), []);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S3
test("inside another file, #, #name and the #/ references of a nested resource with its own $id are left as written", () => {
  const resource = { $id: "urn:okf:nested", properties: { a: { $ref: "#/$defs/s" } }, $defs: { s: text } };
  const content = { properties: { self: { $ref: "#" }, named: { $ref: "#name" }, resource }, $defs: { n: { $anchor: "name" } } };
  const where = withBase(schemaWith("base.yaml"), { "base.yaml": schemaFile(content) });
  withLayout(where, () => {
    assert.deepEqual(extraOf(resolved(where).schema), content);
  });
});

/** Definitions with an anchor, an `$id` and two that refer to one another, and the properties that use them by `#/`. */
const referring = {
  type: "object",
  properties: { a: { $ref: "#/$defs/anchored" }, b: { $ref: "#/$defs/identified" }, tree: { $ref: "#/$defs/node" } },
  $defs: {
    anchored: { $anchor: "name", type: "string" },
    identified: { $id: "urn:okf:identified", type: "integer" },
    node: { type: "object", properties: { other: { $ref: "#/$defs/leaf" } } },
    leaf: { type: "object", properties: { back: { $ref: "#/$defs/node" } } },
    count: integer,
    pick: { $ref: "#/$defs/count" },
  },
};
const REFERRING_VALUE = "{ a: one, b: two, tree: { other: { back: 3 } } }";

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S3
test("a file used whole whose root has an $id keeps its #/ references as written and compiles; a definition of it still reads it", () => {
  const content = { $id: "urn:okf:base", ...referring };
  const where = withBase(
    finding({ extra: { $ref: "base.yaml" }, selected: { $ref: "base.yaml#/$defs/pick" } }),
    { "base.yaml": schemaFile(content) },
    REFERRING_VALUE,
  );
  withLayout(where, () => {
    const result = analyze(where);
    assert.deepEqual(errorRows(result), []);
    const { extra, selected } = propertiesOf(where);
    assert.deepEqual({ extra, selected }, { extra: content, selected: integer });
    assert.equal(issuesOf(result, "extra").length, 2);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S3
test("a file that is the whole schema keeps its #/ references as written and compiles", () => {
  const content = { ...referring, properties: { type: { const: "finding" }, ...referring.properties } };
  const where = withBase(schemaFile({ $ref: "base.yaml" }), { "base.yaml": schemaFile(content) });
  fs.writeFileSync(path.join(where.bundle, "findings", "F-1.md"), "---\ntype: finding\na: 1\nb: two\n---\nBody.\n");
  withLayout(where, () => {
    const result = analyze(where);
    assert.deepEqual(errorRows(result), []);
    assert.deepEqual(resolved(where).schema, content);
    assert.deepEqual(["a", "b"].map((name) => issuesOf(result, name)), [["must be string"], ["must be integer"]]);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S4
test("a definition below a node with its own $id reads that node by #/, not the file root", () => {
  const holder = {
    $id: "urn:okf:holder",
    properties: { p: { $ref: "#/$defs/y" } },
    $defs: { x: { $ref: "#/$defs/y" }, y: integer },
  };
  const where = withBase(
    finding({
      extra: { $ref: "base.yaml#/$defs/holder/properties/p" },
      other: { $ref: "base.yaml#/$defs/holder/$defs/x" },
      chain: { $ref: "base.yaml#/$defs/y" },
    }, { $defs: { y: text } }),
    { "base.yaml": schemaFile({ $defs: { holder, y: { $ref: "base.yaml#/$defs/holder/properties/p" } } }) },
  );
  withLayout(where, () => {
    const { extra, other, chain } = propertiesOf(where);
    assert.deepEqual({ extra, other, chain }, { extra: integer, other: integer, chain: integer });
    assert.deepEqual(issuesOf(analyze(where), "extra"), ["must be integer"]);
    assert.deepEqual(errorRows(analyze(where)), []);
  });
});
