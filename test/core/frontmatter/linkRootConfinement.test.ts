import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { ignoredLinkRoots, resolveFrontmatterLinkRoots } from "../../../src/core/frontmatter/fileLinks";
import type { FileLinkInspectionOptions, LinkRootSource } from "../../../src/core/frontmatter/fileLinkTypes";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";

const files = createNodeFileSystem();

interface Layout {
  readonly workspace: string;
  readonly inside: string;
  readonly outside: string;
  readonly filePath: string;
  readonly done: () => void;
}

/** A workspace folder with a subfolder, a folder next to it, and a document in the workspace. */
function layout(): Layout {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "okf-root-confinement-")));
  const workspace = path.join(base, "workspace");
  const inside = path.join(workspace, "docs");
  const outside = path.join(base, "elsewhere");
  for (const folder of [inside, outside]) {
    fs.mkdirSync(folder, { recursive: true });
  }
  const filePath = path.join(workspace, "a.md");
  fs.writeFileSync(filePath, "x");
  return { workspace, inside, outside, filePath, done: () => fs.rmSync(base, { recursive: true, force: true }) };
}

const options = (l: Layout, extra: Partial<FileLinkInspectionOptions>): FileLinkInspectionOptions => ({
  files,
  filePath: l.filePath,
  workspaceRoots: [l.workspace],
  ...extra,
});

for (const [setting, sourceKey] of [["bundleRoot", "bundleRootSource"], ["projectRoot", "projectRootSource"]] as const) {
  const roots = (l: Layout, value: string, source: LinkRootSource | undefined): FileLinkInspectionOptions =>
    options(l, { [setting]: value, ...(source === undefined ? {} : { [sourceKey]: source }) } as Partial<FileLinkInspectionOptions>);

  // @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S4
  test(`a workspace or folder ${setting} outside every workspace folder is ignored and reported`, async () => {
    const l = layout();
    try {
      const resolved = await resolveFrontmatterLinkRoots(roots(l, l.outside, "workspace"));
      assert.equal(resolved[setting], undefined);
      assert.deepEqual(resolved.ignoredRoots, [{ setting, value: l.outside }]);
      assert.deepEqual(await ignoredLinkRoots(roots(l, l.outside, "workspace")), [{ setting, value: l.outside }]);
    } finally {
      l.done();
    }
  });

  // @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S4
  test(`a workspace or folder ${setting} written relative that climbs out of the workspace is ignored`, async () => {
    const l = layout();
    try {
      const resolved = await resolveFrontmatterLinkRoots(roots(l, path.join("..", "elsewhere"), "workspace"));
      assert.equal(resolved[setting], undefined);
      assert.equal(resolved.ignoredRoots.length, 1);
    } finally {
      l.done();
    }
  });

  // @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S5
  test(`a workspace or folder ${setting} inside a workspace folder is used`, async () => {
    const l = layout();
    try {
      const resolved = await resolveFrontmatterLinkRoots(roots(l, l.inside, "workspace"));
      assert.equal(resolved[setting], l.inside);
      assert.deepEqual(resolved.ignoredRoots, []);
      const relative = await resolveFrontmatterLinkRoots(roots(l, "docs", "workspace"));
      assert.equal(relative[setting], l.inside);
      assert.deepEqual(await ignoredLinkRoots(roots(l, l.inside, "workspace")), []);
    } finally {
      l.done();
    }
  });

  // @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S5
  test(`a user ${setting} outside every workspace folder is used`, async () => {
    const l = layout();
    try {
      for (const source of ["user", undefined] as const) {
        const resolved = await resolveFrontmatterLinkRoots(roots(l, l.outside, source));
        assert.equal(resolved[setting], l.outside);
        assert.deepEqual(resolved.ignoredRoots, []);
      }
      assert.deepEqual(await ignoredLinkRoots(roots(l, l.outside, "user")), []);
    } finally {
      l.done();
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S4
test("a workspace root that is a symbolic link out of the workspace is ignored", async (t) => {
  const l = layout();
  try {
    const link = path.join(l.workspace, "escape");
    try {
      fs.symlinkSync(l.outside, link, "junction");
    } catch {
      t.skip("no permission to create a link here");
      return;
    }
    const resolved = await resolveFrontmatterLinkRoots(options(l, { bundleRoot: link, bundleRootSource: "workspace" }));
    assert.equal(resolved.bundleRoot, undefined);
    assert.equal(resolved.ignoredRoots.length, 1);
  } finally {
    l.done();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-102#S5
test("no root set means nothing is ignored and no file is read", async () => {
  const l = layout();
  try {
    assert.deepEqual((await resolveFrontmatterLinkRoots(options(l, {}))).ignoredRoots, []);
    assert.deepEqual(await ignoredLinkRoots(options(l, {})), []);
    assert.deepEqual(await ignoredLinkRoots(options(l, { bundleRoot: "  ", bundleRootSource: "workspace" })), []);
  } finally {
    l.done();
  }
});
