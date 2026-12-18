import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { BEHAVIOUR_ID, sampleManifest, writeSampleChunks } from "./fixture";
import { MANIFEST_FILE, checkManifestFormat, readBody, readManifest, readManifestIfPresent, requirementPagePath } from "./manifest";

function temp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "requirements-manifest-"));
}

test("a manifest of the format this site reads is accepted", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  const manifest = sampleManifest();
  assert.equal(checkManifestFormat(manifest), manifest);
});

test("a manifest of another format version is refused with the message of the okfreq embedding guide", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S3
  assert.throws(() => checkManifestFormat({ ...sampleManifest(), format_version: 2 }), { message: "okfreq report manifest: format 2 is not supported by this site (supported: 1)." });
  assert.throws(() => checkManifestFormat({ ...sampleManifest(), format_version: undefined }), /format undefined is not supported by this site \(supported: 1\)\./u);
});

test("a file that is not a manifest, or whose links are not folder links, is refused", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S3
  assert.throws(() => checkManifestFormat({ ...sampleManifest(), manifest_format: "other" }), /is not an okfreq report manifest/u);
  assert.throws(() => checkManifestFormat(null), /is not an okfreq report manifest/u);
  assert.throws(() => checkManifestFormat({ ...sampleManifest(), links: "file" }), /not folder links/u);
});

test("missing chunks stop the build and say how to write them; the lenient reader returns nothing", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S3
  const dir = temp();
  try {
    assert.throws(() => readManifest(dir), /The requirements chunks are missing: .*manifest\.json does not exist \(run `just requirements-chunks`\)\./u);
    assert.equal(readManifestIfPresent(dir), undefined);
    fs.writeFileSync(path.join(dir, MANIFEST_FILE), JSON.stringify({ ...sampleManifest(), format_version: 2 }));
    assert.throws(() => readManifestIfPresent(dir), /format 2 is not supported/u, "a manifest the site refuses is not taken for a missing one");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the chunks of a folder are read: the manifest, the body of a page and the page of a requirement", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  const dir = temp();
  try {
    const written = writeSampleChunks(dir);
    const manifest = readManifest(dir);
    assert.deepEqual(manifest, JSON.parse(JSON.stringify(written)));
    const behaviour = manifest.pages.find((page) => page.id === BEHAVIOUR_ID);
    assert.ok(behaviour);
    assert.match(readBody(dir, behaviour), /^<div class="okfreq-report">/u);
    assert.equal(requirementPagePath(manifest, BEHAVIOUR_ID), `area/${BEHAVIOUR_ID}`);
    assert.equal(requirementPagePath(manifest, "SwRS-X-002"), undefined, "a retired requirement has no page");
    assert.equal(requirementPagePath(manifest, "SwRS-X-999"), undefined, "an unknown one has none");
    assert.equal(requirementPagePath(undefined, BEHAVIOUR_ID), undefined, "no manifest, no page");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
