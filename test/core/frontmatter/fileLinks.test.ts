import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import {
  inspectFrontmatterLinks,
  pendingFrontmatterLinks,
  resolveFrontmatterLinkRoots,
} from "../../../src/core/frontmatter/fileLinks";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";

const files = createNodeFileSystem();

const linkAnnotation = {
  resolution: "document-relative",
  syntax: "plain",
};

function inspect(frontmatter: Record<string, unknown>, schema: Record<string, unknown>) {
  return pendingFrontmatterLinks(frontmatter, schema);
}

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-016#S4
// @tests_req SwRS-MDOKFSTUDIO-FM-012#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-012#S4
test("link annotations read target fields and exact marker lines afresh", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-details-"));
  const target = path.join(root, "target.md");
  const schema = { properties: { target: { "x-okf-link": {
    ...linkAnnotation,
    tooltip_shows_fields: ["description", "missing"],
    preview_shows_fields: ["description"],
    show_line_number: true,
    basename_marker: "@tests_req",
    id_marker: "id",
  } } } };
  try {
    fs.writeFileSync(target, "---\ndescription: 'The <tool> SHALL work.'\n---\n@tests_req REQ-10\n@tests_req REQ-1\n");
    const read = async () => (await inspectFrontmatterLinks({ id: "REQ-1", target: "target.md" }, schema, {
      files, filePath: path.join(root, "REQ-1.md"), workspaceRoots: [root],
    }))[0];
    assert.deepEqual((await read()).tooltipFields, { description: "The <tool> SHALL work." });
    assert.deepEqual((await read()).previewFields, { description: "The <tool> SHALL work." });
    assert.equal((await read()).markerLine, 5);
    fs.writeFileSync(target, "---\ndescription: Updated\n---\n");
    assert.deepEqual((await read()).previewFields, { description: "Updated" });
    assert.equal((await read()).markerLine, undefined);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S2
test("a listed field named like a member of an object, __proto__ included, is a field like any other", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-proto-"));
  const target = path.join(root, "target.md");
  const listed = ["__proto__", "constructor", "toString", "owner"];
  const schema = { properties: { target: { "x-okf-link": {
    ...linkAnnotation, tooltip_shows_fields: listed, preview_shows_fields: listed,
  } } } };
  try {
    const read = async (frontmatter: string) => {
      fs.writeFileSync(target, `---\n${frontmatter}---\n`);
      return (await inspectFrontmatterLinks({ target: "target.md" }, schema, {
        files, filePath: path.join(root, "doc.md"), workspaceRoots: [root],
      }))[0];
    };
    const all = await read("__proto__: p\nconstructor: c\ntoString: t\nowner: Bob\n");
    for (const shown of [all.tooltipFields!, all.previewFields!]) {
      assert.deepEqual(Object.entries(shown), [["__proto__", "p"], ["constructor", "c"], ["toString", "t"], ["owner", "Bob"]]);
      assert.equal(Object.getPrototypeOf(shown), Object.prototype);
    }
    for (const frontmatter of ["owner: Bob\n", "__proto__:\n  a: 1\nowner: Bob\n"]) {
      const left = await read(frontmatter);
      assert.deepEqual(Object.entries(left.tooltipFields!), [["owner", "Bob"]], frontmatter);
      assert.deepEqual(Object.entries(left.previewFields!), [["owner", "Bob"]], frontmatter);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-012#S4
// @tests_req SwRS-MDOKFSTUDIO-FM-012#S6
test("link display options reject invalid metadata", () => {
  for (const annotation of [
    { tooltip_shows_fields: "description" },
    { preview_shows_fields: [42] },
    { show_line_number: "true" },
  ]) {
    const results = inspect({ target: "target.md" }, {
      properties: { target: { "x-okf-link": { ...linkAnnotation, ...annotation } } },
    });
    assert.equal(results[0].code, "E10");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-012#S3
test("oneOf annotations are collected only when exactly one branch matches", () => {
  const schema: Record<string, unknown> = {
    type: "object",
    properties: {
      target: {
        oneOf: [
          { type: "string", "x-okf-link": linkAnnotation },
          { const: "same", "x-okf-link": linkAnnotation },
        ],
      },
    },
  };

  const ambiguous = inspect({ target: "same" }, schema);
  assert.deepEqual(ambiguous, []);

  const unique = inspect({ target: "other" }, schema);
  assert.equal(unique.length, 1);
  assert.equal(unique[0].fieldPath, "target");
  assert.equal(unique[0].status, "pending");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-012#S2
test("conditional, patternProperties, and additionalProperties schemas are traversed", () => {
  const schema: Record<string, unknown> = {
    type: "object",
    properties: {
      kind: { type: "string" },
      metadata: {
        type: "object",
        properties: {
          declared: { type: "string" },
        },
        patternProperties: {
          "^pattern_": { type: "string", "x-okf-link": linkAnnotation },
        },
        additionalProperties: { type: "string", "x-okf-link": linkAnnotation },
      },
    },
    if: {
      properties: { kind: { const: "special" } },
      required: ["kind"],
    },
    then: {
      properties: {
        specialTarget: { type: "string", "x-okf-link": linkAnnotation },
      },
    },
    else: {
      properties: {
        ordinaryTarget: { type: "string", "x-okf-link": linkAnnotation },
      },
    },
  };

  const special = inspect({
    kind: "special",
    specialTarget: "special.md",
    ordinaryTarget: "ordinary.md",
    metadata: {
      declared: "declared.md",
      pattern_target: "pattern.md",
      extra: "extra.md",
    },
  }, schema);
  assert.deepEqual(
    special.map((link) => link.fieldPath).sort(),
    ["metadata.extra", "metadata.pattern_target", "specialTarget"],
  );

  const ordinary = inspect({
    kind: "ordinary",
    specialTarget: "special.md",
    ordinaryTarget: "ordinary.md",
    metadata: {
      pattern_target: "pattern.md",
      extra: "extra.md",
    },
  }, schema);
  assert.deepEqual(
    ordinary.map((link) => link.fieldPath).sort(),
    ["metadata.extra", "metadata.pattern_target", "ordinaryTarget"],
  );
});

// @tests_req SwRS-MDOKFSTUDIO-FM-013#S10
// @tests_req SwRS-MDOKFSTUDIO-FM-013#S11
test("document-relative links stay inside workspace roots unless explicitly allowed", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-containment-"));
  const workspace = path.join(root, "workspace");
  const source = path.join(workspace, "docs", "active.md");
  const outside = path.join(root, "outside", "target.md");
  fs.mkdirSync(path.dirname(source), { recursive: true });
  fs.mkdirSync(path.dirname(outside), { recursive: true });
  fs.writeFileSync(source, "# Active\n", "utf8");
  fs.writeFileSync(outside, "# Outside\n", "utf8");
  const schema = {
    type: "object",
    properties: {
      target: { type: "string", "x-okf-link": linkAnnotation },
    },
  } as Record<string, unknown>;
  try {
    const blocked = (await inspectFrontmatterLinks(
      { target: "../../outside/target.md" },
      schema,
      { files, filePath: source, workspaceRoots: [workspace] },
    ))[0];
    assert.equal(blocked?.code, "E10");
    assert.match(blocked?.message ?? "", /navigation root/u);

    const allowed = (await inspectFrontmatterLinks(
      { target: "../../outside/target.md" },
      schema,
      { files, filePath: source, workspaceRoots: [workspace], allowOutsideWorkspaceLinks: true },
    ))[0];
    assert.equal(allowed?.status, "valid");
    assert.equal(allowed?.resolvedPath, fs.realpathSync(outside));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("auto-detected git roots outside the workspace are ignored", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-project-root-"));
  const workspace = path.join(root, "workspace");
  const source = path.join(workspace, "active.md");
  const projectTarget = path.join(root, "project-target.md");
  fs.mkdirSync(path.join(root, ".git"), { recursive: true });
  fs.mkdirSync(workspace, { recursive: true });
  fs.writeFileSync(source, "# Active\n", "utf8");
  fs.writeFileSync(projectTarget, "# Project target\n", "utf8");
  try {
    const roots = await resolveFrontmatterLinkRoots({
      files,
      filePath: source,
      workspaceRoots: [workspace],
    });
    assert.equal(roots.projectRoot, undefined);

    const explicit = await resolveFrontmatterLinkRoots({
      files,
      filePath: source,
      projectRoot: root,
      workspaceRoots: [workspace],
    });
    assert.equal(explicit.projectRoot, fs.realpathSync(root));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-013#S7
// @tests_req SwRS-MDOKFSTUDIO-FM-013#S8
test("a configured root is the one used, and one that is not a folder is unavailable with no fall back", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-configured-root-")));
  const source = path.join(root, "active.md");
  // Both conventions find a root here: an index file for the bundle, a Git folder for the project.
  fs.mkdirSync(path.join(root, ".git"));
  fs.mkdirSync(path.join(root, "docs"));
  fs.mkdirSync(path.join(root, "bundle", "docs"), { recursive: true });
  for (const file of [source, path.join(root, "index.md"), path.join(root, "docs", "t.md"), path.join(root, "bundle", "docs", "t.md")]) {
    fs.writeFileSync(file, "# A\n", "utf8");
  }
  const inspect = async (target: string, resolution: string, settings: Record<string, string>) => (await inspectFrontmatterLinks(
    { target },
    { properties: { target: { "x-okf-link": { resolution, syntax: "plain" } } } },
    { files, filePath: source, workspaceRoots: [root], ...settings },
  ))[0]!;
  try {
    const bundled = await inspect("docs/t.md", "bundle-relative", { bundleRoot: "bundle" });
    assert.equal(bundled.resolvedPath, path.join(root, "bundle", "docs", "t.md"));
    assert.equal((await inspect("bundle/docs/t.md", "project-relative", { projectRoot: root })).status, "valid");
    for (const value of ["missing", path.join("docs", "t.md")]) {
      for (const [setting, resolution] of [["bundleRoot", "bundle-relative"], ["projectRoot", "project-relative"]] as const) {
        const result = await inspect("docs/t.md", resolution, { [setting]: value });
        assert.equal(result.code, "W15", `${setting} ${value}`);
        assert.equal(result.message, `Skipped file-link check at 'target': ${resolution} root is unavailable`);
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S5
test("a line label needs the marker and the identity on one line, the identity being the field or the document name", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-line-"));
  fs.writeFileSync(path.join(root, "target.md"), "Evidence target\nEvidence active\nEvidence ddx\nxEvidence dd\n");
  const markerLine = async (frontmatter: Record<string, unknown>, idMarker: string | undefined) => (await inspectFrontmatterLinks(
    { ...frontmatter, target: "target.md" },
    { properties: { target: { "x-okf-link": {
      ...linkAnnotation, show_line_number: true, basename_marker: "Evidence", ...(idMarker ? { id_marker: idMarker } : {}),
    } } } },
    { files, filePath: path.join(root, "active.md"), workspaceRoots: [root] },
  ))[0]!.markerLine;
  try {
    assert.equal(await markerLine({ id: "dd" }, "id"), undefined, "neither ddx nor xEvidence matches dd");
    assert.equal(await markerLine({}, "id"), undefined, "a field the document does not define: the file name is not used");
    assert.equal(await markerLine({ id: "dd" }, undefined), 2, "without id_marker, the name of the document, not of the target");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S9
test("a linked file is read up to 64 KiB, and fields past the cap are unavailable with the reason", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-cap-"));
  const schema = { properties: { target: { "x-okf-link": {
    ...linkAnnotation,
    tooltip_shows_fields: ["description"],
    show_line_number: true,
    basename_marker: "@tests_req",
    id_marker: "id",
  } } } };
  const asked: number[] = [];
  const counting = {
    ...files,
    readFile: () => Promise.reject(new Error("a linked file is never read whole")),
    readFilePrefix: (file: string, maxBytes: number) => {
      asked.push(maxBytes);
      return files.readFilePrefix(file, maxBytes);
    },
  };
  const read = async () => (await inspectFrontmatterLinks({ id: "REQ-1", target: "target.md" }, schema, {
    files: counting, filePath: path.join(root, "REQ-1.md"), workspaceRoots: [root],
  }))[0]!;
  const target = path.join(root, "target.md");
  const filler = "x".repeat(70 * 1024);
  try {
    // The block ends inside the cap: its fields show, the marker beyond the cap is not found.
    fs.writeFileSync(target, `---\ndescription: Inside\n---\n${filler}\n@tests_req REQ-1\n`);
    const inside = await read();
    assert.deepEqual(inside.tooltipFields, { description: "Inside" });
    assert.equal(inside.markerLine, undefined);
    assert.equal(inside.detailsUnavailable, undefined);
    // The block ends after the cap: no field, a reason that names the cap.
    fs.writeFileSync(target, `---\ntitle: ${filler}\ndescription: Late\n---\n`);
    const late = await read();
    assert.equal(late.status, "valid");
    assert.equal(late.tooltipFields, undefined);
    assert.match(late.detailsUnavailable ?? "", /64 KiB/u);
    assert.ok(asked.length === 2 && asked.every((bytes) => bytes === 64 * 1024), "at most 64 KiB is asked");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-013#S1
test("links, configured roots and default roots accept a name that starts with two dots", async () => {
  const parent = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-two-dots-")));
  const workspace = path.join(parent, "workspace");
  const drafts = path.join(workspace, "..drafts");
  const source = path.join(workspace, "active.md");
  fs.mkdirSync(path.join(drafts, ".git"), { recursive: true });
  for (const file of [source, path.join(workspace, "index.md"), path.join(drafts, "note.md"), path.join(parent, "outside.md")]) {
    fs.writeFileSync(file, "# A\n", "utf8");
  }
  const inspect = async (target: string, resolution: string, settings: Record<string, string> = {}) => (await inspectFrontmatterLinks(
    { target },
    { properties: { target: { "x-okf-link": { resolution, syntax: "plain" } } } },
    { files, filePath: source, workspaceRoots: [workspace], ...settings },
  ))[0]!;
  try {
    const roots = { bundleRoot: workspace, projectRoot: workspace };
    for (const resolution of ["document-relative", "bundle-relative", "project-relative"]) {
      const inside = await inspect("..drafts/note.md", resolution, roots);
      assert.equal(inside.status, "valid", resolution);
      assert.equal(inside.resolvedPath, path.join(drafts, "note.md"), resolution);
      assert.equal((await inspect("../outside.md", resolution, roots)).code, "E10", resolution);
    }
    const configured = await resolveFrontmatterLinkRoots({
      files, filePath: source, workspaceRoots: [workspace],
      bundleRoot: "..drafts", bundleRootSource: "workspace",
      projectRoot: "..drafts", projectRootSource: "workspace",
    });
    assert.equal(configured.bundleRoot, drafts);
    assert.equal(configured.projectRoot, drafts);
    assert.deepEqual(configured.ignoredRoots, []);
    const detected = await resolveFrontmatterLinkRoots({
      files, filePath: path.join(drafts, "note.md"), workspaceRoots: [workspace],
      schemaDirectory: path.join(workspace, "_schema"),
    });
    assert.equal(detected.bundleRoot, workspace);
    assert.equal(detected.projectRoot, drafts);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});
