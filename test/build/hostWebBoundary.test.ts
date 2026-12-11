/**
 * The layer rules of `src/host-web/` (CR 596): the web host may build on core, host-api, session
 * and host-memory; it may not import the VS Code host, the page sources, node-services or a Node
 * built-in, and no other layer imports it. dependency-cruiser runs over a small tree of the layers,
 * with the project's own rules, and each rule must flag its case and only that.
 */

import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { test } from "node:test";

const root = path.resolve(__dirname, "..", "..", "..");

function violationsOf(files: Record<string, string>): Array<{ rule: string; from: string; to: string }> {
  const directory = mkdtempSync(path.join(tmpdir(), "host-web-boundary-"));
  try {
    for (const [name, source] of Object.entries(files)) {
      const target = path.join(directory, name);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, source, "utf8");
    }
    const result = spawnSync(process.execPath, [
      path.join(root, "node_modules", "dependency-cruiser", "bin", "dependency-cruiser.mjs"),
      "src", "--config", path.join(root, ".dependency-cruiser.cjs"), "--output-type", "json",
    ], { cwd: directory, encoding: "utf8", maxBuffer: 20_000_000 });
    const report = JSON.parse(result.stdout) as {
      summary: { violations: Array<{ rule: { name: string }; from: string; to: string }> };
    };
    return report.summary.violations.map((violation) => ({
      rule: violation.rule.name, from: violation.from, to: violation.to,
    }));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const rulesOf = (violations: Array<{ rule: string; from: string }>, from: string): string[] =>
  violations.filter((violation) => violation.from === from).map((violation) => violation.rule).sort();

test("the web host layer: allowed imports pass, each forbidden one is flagged by its own rule", () => {
  const violations = violationsOf({
    "src/core/c.js": "export const c = 1;\n",
    "src/host-api/h.js": "export const h = 1;\n",
    "src/session/s.js": "import { c } from \"../core/c.js\";\nexport const s = c;\n",
    "src/host-memory/m.js": "import { h } from \"../host-api/h.js\";\nexport const m = h;\n",
    "src/page/p.js": "export const p = 1;\n",
    "src/node-services/n.js": "export const n = 1;\n",
    "src/host-vscode/v.js": "export const v = 1;\n",
    "src/host-web/ok.js": [
      "import { c } from \"../core/c.js\";",
      "import { h } from \"../host-api/h.js\";",
      "import { s } from \"../session/s.js\";",
      "import { m } from \"../host-memory/m.js\";",
      "export const ok = [c, h, s, m];",
      "",
    ].join("\n"),
    "src/host-web/bad.js": [
      "import { p } from \"../page/p.js\";",
      "import { n } from \"../node-services/n.js\";",
      "import { v } from \"../host-vscode/v.js\";",
      "import * as fs from \"node:fs\";",
      "export const bad = [p, n, v, fs];",
      "",
    ].join("\n"),
    "src/session/uses-web.js": "import { ok } from \"../host-web/ok.js\";\nexport const u = ok;\n",
    "src/host-vscode/uses-web.js": "import { ok } from \"../host-web/ok.js\";\nexport const w = ok;\n",
  });
  assert.deepEqual(rulesOf(violations, "src/host-web/ok.js"), [], "the allowed layers");
  const bad = rulesOf(violations, "src/host-web/bad.js");
  assert.ok(bad.includes("host-web-layers"), JSON.stringify(bad));
  assert.ok(bad.includes("host-web-no-node-builtins"), JSON.stringify(bad));
  const layers = violations.filter((violation) => violation.rule === "host-web-layers" && violation.from === "src/host-web/bad.js");
  assert.deepEqual(layers.map((violation) => violation.to).sort(),
    ["src/host-vscode/v.js", "src/node-services/n.js", "src/page/p.js"]);
  assert.ok(rulesOf(violations, "src/session/uses-web.js").includes("host-web-is-a-leaf"), "a layer importing the web host");
  assert.ok(rulesOf(violations, "src/host-vscode/uses-web.js").includes("host-web-is-a-leaf"), "the VS Code host importing the web host");
});
