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

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-023#S11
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

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-023#S11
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

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-023#S11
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

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-023#S11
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

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-023#S11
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

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-023#S11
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

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-023#S11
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
