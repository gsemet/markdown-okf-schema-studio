import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { analyzeFrontmatter } from "../../../src/core/frontmatter/okfFrontmatter";
import { MAX_PATTERN_VALUE_LENGTH, unsafePatternReason } from "../../../src/core/frontmatter/patternGuard";
import { nodeSchemaFiles } from "../../../src/node-services/schemaFiles";

function analyze(schema: string, document: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-pattern-"));
  try {
    fs.mkdirSync(path.join(root, "_schema"));
    fs.writeFileSync(path.join(root, "_schema", "doc.schema.yaml"), schema);
    fs.writeFileSync(path.join(root, "a.md"), document);
    return analyzeFrontmatter({
      schemaFiles: nodeSchemaFiles,
      filePath: path.join(root, "a.md"),
      sourceText: document,
      stopDir: root,
      strictAdditionalProperties: false,
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const SCHEMA = [
  "type: object",
  "properties:",
  "  type: { const: doc }",
  "  code: { type: string, pattern: '^(a+)+$' }",
  "  name: { type: string, pattern: '^[a-z]+$' }",
  "required: [type]",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-093#S1
test("a pattern with nested quantifiers is not run: the field is shown as not checked", () => {
  // On the previous code `^(a+)+$` against 30 `a` then `!` backtracked for about 4 s (measured on a
  // developer machine: 26 characters 2.4 s, 30 characters 3.9 s, 32 characters 38 s).
  const value = `${"a".repeat(30)}!`;
  const started = Date.now();
  const result = analyze(SCHEMA, `---\ntype: doc\ncode: "${value}"\nname: ABC\n---\nBody\n`);
  assert.ok(Date.now() - started < 2000, "the analysis returns at once");
  const code = result.fields.find((field) => field.name === "code");
  assert.deepEqual(code?.issues.map((issue) => issue.severity), ["warning"]);
  assert.match(code?.issues[0]?.message ?? "", /\^\(a\+\)\+\$.*not checked/u);
  // Another field of the same frontmatter is still validated.
  const name = result.fields.find((field) => field.name === "name");
  assert.deepEqual(name?.issues.map((issue) => issue.severity), ["error"]);
  assert.equal(result.summary.errors, 1);
  assert.equal(result.summary.warnings, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-093#S2
test("a safe pattern is checked, and a value over the length cap is not matched", () => {
  const ok = analyze(SCHEMA, "---\ntype: doc\nname: abc\n---\n");
  assert.equal(ok.fields.find((field) => field.name === "name")?.issues.length, 0);
  const long = "a".repeat(MAX_PATTERN_VALUE_LENGTH + 1);
  const result = analyze(SCHEMA, `---\ntype: doc\nname: ${long}\n---\n`);
  const name = result.fields.find((field) => field.name === "name");
  assert.deepEqual(name?.issues.map((issue) => issue.severity), ["warning"]);
});

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-093#S1
test("the shapes that backtrack exponentially are refused, linear ones are not", () => {
  for (const pattern of ["^(a+)+$", "(a*)*b", "^(a|aa)+$", "((a+)b)+", "(.*a){3,}", "(a)\\1", "^(a?){10,}$"]) {
    assert.notEqual(unsafePatternReason(pattern), null, pattern);
  }
  for (const pattern of ["^[a-z]+$", "^(foo|bar)+$", "^\\d{4}-\\d{2}$", "^(?:ab)+$", "^[^@]+@[^@]+\\.[a-z]+$", "(a)?b"]) {
    assert.equal(unsafePatternReason(pattern), null, pattern);
  }
  assert.notEqual(unsafePatternReason("a".repeat(2000)), null);
});
