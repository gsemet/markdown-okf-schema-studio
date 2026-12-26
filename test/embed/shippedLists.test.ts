/**
 * The lists of what ships that the audit reads (`out/reports/shipped/`), as the real builds of
 * `npm run test:embed` wrote them: the VSIX bundles and the embed package (`npm run package:embed`)
 * and the Copilot canvas plugin (`scripts/copilot-canvas.mjs`).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

const root = path.resolve(__dirname, "../../..");

const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(root, file), "utf8")) as T;

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S1
test("the lists of the three targets hold what each of them ships, development dependencies included", () => {
  const listed = (target: string) => read<{ packages: { name: string; version: string }[] }>(`out/reports/shipped/${target}.json`)
    .packages.map(({ name, version }) => `${name}@${version}`);
  const [vsix, embed, canvas] = ["vsix", "embed", "canvas"].map(listed);
  const records = read<{ package: string; version: string }[]>("scripts/audit-exceptions.json");

  for (const packages of [vsix, embed, canvas]) {
    assert.ok(packages.some((key) => key.startsWith("@excalidraw/excalidraw@")), "Excalidraw is a development dependency that ships");
    const nanoid = packages.filter((key) => key.startsWith("nanoid@3.")).map((key) => key.slice("nanoid@".length).split(".").map(Number));
    assert.ok(nanoid.length > 0 && nanoid.every(([, minor, patch]) => minor > 3 || (minor === 3 && patch >= 18)), "nanoid 3 ships, patched");
    for (const { package: name, version } of records) assert.ok(!packages.includes(`${name}@${version}`), `${name}@${version} is recorded`);
  }
  const jsYaml = (packages: string[]) => packages.some((key) => key.startsWith("js-yaml@"));
  assert.deepEqual([jsYaml(vsix), jsYaml(embed), jsYaml(canvas)], [false, false, true], "only the canvas plugin holds js-yaml");
});
