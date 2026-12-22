import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { SITE_URL } from "../socialCard";
import { requirementCards } from "./cards";
import { BEHAVIOUR_ID, USE_CASE_ID, sampleManifest, writeSampleChunks } from "./fixture";
import { shareCard } from "./frame";
import { AREA_COLOURS } from "./theme";
import { redirectDocument, writeRequirementsPages } from "./write";

function withSample(check: (site: string, chunks: string) => void, manifest = sampleManifest()): void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "requirements-write-"));
  try {
    const chunks = path.join(root, "chunks");
    writeSampleChunks(chunks, manifest);
    check(path.join(root, "site"), chunks);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("a page is written at the folder of its address, the retired requirement has none, and the assets sit next to the home", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  withSample((site, chunks) => {
    const manifest = writeRequirementsPages(site, chunks, process.cwd());
    for (const page of manifest.pages) {
      const file = path.join(site, "requirements", ...page.path.split("/").filter(Boolean), "index.html");
      assert.ok(fs.existsSync(file), file);
      assert.ok(fs.readFileSync(file, "utf8").includes(page.path === "" ? "<p>home</p>" : `<p>${page.path}</p>`));
    }
    assert.ok(!fs.existsSync(path.join(site, "requirements", "area", "SwRS-X-002")), "no folder for a retired requirement");
    assert.deepEqual(fs.readdirSync(path.join(site, "requirements")).sort(), ["area", "index.html", "search-index.js", "site.css", "viewer.css", "viewer.js"]);
    assert.ok(fs.readFileSync(path.join(site, "requirements", "viewer.css"), "utf8").includes("okfreq-report"));
    assert.ok(fs.readFileSync(path.join(site, "requirements", "site.css"), "utf8").includes("--okfreq-bg:#f5f1e8"));
    assert.ok(fs.existsSync(path.join(site, "requirements", "area", USE_CASE_ID, "index.html")));
    assert.ok(fs.existsSync(path.join(site, "requirements", "area", BEHAVIOUR_ID, "index.html")));
  });
});

test("requirements.html redirects to requirements/ with a link, the canonical address and the tags of the home", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-012#S6
  withSample((site, chunks) => {
    const manifest = writeRequirementsPages(site, chunks, process.cwd());
    const html = fs.readFileSync(path.join(site, "requirements.html"), "utf8");
    assert.ok(html.includes('<meta http-equiv="refresh" content="0; url=requirements/">'));
    assert.ok(html.includes(`<link rel="canonical" href="${SITE_URL}requirements/">`));
    assert.ok(html.includes('<a href="requirements/">requirements/</a>'));
    const home = manifest.pages[0];
    assert.ok(home);
    const homeHtml = fs.readFileSync(path.join(site, "requirements", "index.html"), "utf8");
    const tags = (text: string): string[] => text.match(/<meta (?:name|property)="(?:description|og:[^"]*|twitter:[^"]*)" content="[^"]*">/gu) ?? [];
    assert.deepEqual(tags(html), tags(homeHtml));
    assert.equal(html, redirectDocument(shareCard(manifest, home)));
  });
});

test("a manifest the site cannot read, or chunks that are missing, stop the writing before any page and any search index", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S3
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-011#S2
  const writesNothing = (site: string): void => {
    assert.ok(!fs.existsSync(path.join(site, "requirements")), "no requirements folder");
    assert.ok(!fs.existsSync(path.join(site, "requirements", "search-index.js")), "no search index");
  };
  withSample((site, chunks) => {
    fs.rmSync(path.join(chunks, "manifest.json"));
    assert.throws(() => writeRequirementsPages(site, chunks, process.cwd()), {
      message: `The requirements chunks are missing: ${path.join(chunks, "manifest.json")} does not exist (run \`just requirements-chunks\`).`,
    });
    writesNothing(site);
  });
  withSample((site, chunks) => {
    fs.writeFileSync(path.join(chunks, "manifest.json"), JSON.stringify({ hello: "not a manifest" }));
    assert.throws(() => writeRequirementsPages(site, chunks, process.cwd()), { message: "okfreq report manifest: this file is not an okfreq report manifest." });
    writesNothing(site);
  });
  withSample((site, chunks) => {
    assert.throws(() => writeRequirementsPages(site, chunks, process.cwd()), { message: "okfreq report manifest: format 2 is not supported by this site (supported: 1)." });
    writesNothing(site);
  }, { ...sampleManifest(), format_version: 2 });
});

test("more product scopes than scope colours stop the writing and say where to add a colour", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S4
  const base = sampleManifest();
  const scopes = Array.from({ length: AREA_COLOURS.length + 1 }, (_, index) => ({ ...base.scopes[0]!, id: `s${index}` }));
  withSample((site, chunks) => {
    assert.throws(() => writeRequirementsPages(site, chunks, process.cwd()), /add one to AREA_COLOURS/u);
  }, { ...base, scopes });
});

test("one picture is drawn for the home and one for every scope, the scope shown apart included", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-012#S2
  const base = sampleManifest();
  const scopes = [...base.scopes, { ...base.scopes[0]!, id: "delivery", title: "Delivery", apart: true, colour: "#737373" }];
  const cards = requirementCards({ scopes });
  assert.deepEqual(cards.map((card) => card.name), ["areas-card", "area-area", "area-delivery"]);
  assert.ok(cards[1]!.html.includes("An area") && cards[1]!.html.includes("#0f766e"));
  assert.ok(cards[2]!.html.includes("#737373"));
});
