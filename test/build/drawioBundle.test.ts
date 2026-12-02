/**
 * The draw.io drawer bundle (`scripts/drawio-bundle.mjs`): the two vendored viewer files go in
 * verbatim and checked by sha256, a file that differs from `SOURCE.json` stops the build, the
 * build does not depend on the working directory, and the drawer bundle stays within its size
 * budget and out of the common page bundle.
 */
import * as assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

const root = path.resolve(__dirname, "../../..");
const drawio = require(path.join(root, "scripts", "drawio-bundle.mjs")) as {
  DRAWIO_VENDORED_SCRIPTS: string[];
  readDrawioVendor(directory?: string): { source: { tag: string; commit: string; files: Record<string, { bytes: number; sha256: string }> }; files: Record<string, Buffer> };
  buildDrawioBundle(options?: { minify?: boolean; absWorkingDir?: string; vendorDirectory?: string }): Promise<Buffer>;
};

/** The measured size of the draw.io drawer (bytes), plus 10 %: a growth beyond this is a decision, not an accident. */
const MEASURED_DRAWIO_BYTES = 9_241_861;
const DRAWIO_BUDGET = Math.round(MEASURED_DRAWIO_BYTES * 1.1);

const sha256 = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

/** A copy of `vendor/drawio/` in a temporary folder, for a test that damages it. */
function copyOfVendor(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-drawio-vendor-"));
  fs.cpSync(path.join(root, "vendor", "drawio"), directory, { recursive: true });
  return directory;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-139#S2
test("vendor/drawio/ holds the files SOURCE.json records, and the bundle holds the two scripts verbatim in their order", async () => {
  const { source, files } = drawio.readDrawioVendor();
  assert.match(source.tag, /^v\d+\.\d+\.\d+$/u, "SOURCE.json names the upstream tag");
  assert.match(source.commit, /^[0-9a-f]{40}$/u, "SOURCE.json names the upstream commit");
  for (const [name, expected] of Object.entries(source.files)) {
    assert.equal(files[name]!.length, expected.bytes, `${name}: size`);
    assert.equal(sha256(files[name]!), expected.sha256, `${name}: sha256`);
  }
  const bundle = await drawio.buildDrawioBundle();
  const first = bundle.indexOf(files["viewer-static.min.js"]!);
  const second = bundle.indexOf(files["stencils.min.js"]!);
  assert.ok(first > 0, "viewer-static.min.js is in the bundle, unedited");
  assert.ok(second > first, "stencils.min.js follows it, unedited");
  assert.equal(drawio.DRAWIO_VENDORED_SCRIPTS.join(), "viewer-static.min.js,stencils.min.js");
  assert.ok(bundle.length <= DRAWIO_BUDGET, `the drawer is ${bundle.length} bytes, the budget is ${DRAWIO_BUDGET}`);
  assert.ok(bundle.length > first + second, "the drawer follows the vendored files");
  const own = bundle.toString("utf8", 0, first) + bundle.toString("utf8", second + files["stencils.min.js"]!.length);
  assert.doesNotMatch(own.slice(0, 20), /^"use strict"/u, "no top-level directive makes the vendored code strict");
  assert.ok(own.includes("studioDiagramDrawers"), "the drawer registers itself after the vendored code");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-139#S2
test("a vendored file that differs from SOURCE.json stops the build, whichever file and whatever the change", async () => {
  for (const name of ["viewer-static.min.js", "stencils.min.js", "LICENSE"]) {
    const directory = copyOfVendor();
    try {
      const target = path.join(directory, name);
      const bytes = fs.readFileSync(target);
      // One changed byte: same size, another sha256.
      bytes[10] = bytes[10]! ^ 1;
      fs.writeFileSync(target, bytes);
      assert.throws(() => drawio.readDrawioVendor(directory), new RegExp(`vendor/drawio/${name.replace(".", "\\.")} does not match SOURCE\\.json`, "u"), `${name}: read`);
      await assert.rejects(drawio.buildDrawioBundle({ vendorDirectory: directory }), /does not match SOURCE\.json/u, `${name}: build`);
      // A longer file.
      fs.writeFileSync(target, Buffer.concat([fs.readFileSync(path.join(root, "vendor", "drawio", name)), Buffer.from("\n")]));
      assert.throws(() => drawio.readDrawioVendor(directory), /does not match SOURCE\.json/u, `${name}: size`);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-139#S2
test("the build reads the vendored files from the repository, not from the working directory", async () => {
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), "studio-drawio-cwd-"));
  const previous = process.cwd();
  try {
    process.chdir(elsewhere);
    const bundle = await drawio.buildDrawioBundle({ absWorkingDir: root });
    process.chdir(previous);
    const reference = await drawio.buildDrawioBundle({ absWorkingDir: root });
    assert.equal(sha256(bundle), sha256(reference), "the same bytes from another working directory");
  } finally {
    process.chdir(previous);
    fs.rmSync(elsewhere, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-139#S2
test("the common page bundle holds nothing of the viewer: it loads only on a page with a draw.io figure", () => {
  const page = fs.readFileSync(path.join(root, "src", "page", "main.ts"), "utf8");
  assert.doesNotMatch(page, /drawioPreview|viewer-static|mxStencilRegistry/u);
  const ignored = fs.existsSync(path.join(root, ".vscodeignore")) ? fs.readFileSync(path.join(root, ".vscodeignore"), "utf8") : "";
  assert.match(ignored, /^vendor\/\*\*$/mu, ".vscodeignore keeps the vendored sources out of the package");
});
