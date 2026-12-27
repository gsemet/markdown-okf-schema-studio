/**
 * The walk of the delivery use case "an agent writes a document that Studio renders": the plugin's
 * skills are installed as an agent host installs them, and every complete example of the installed
 * writing skill is written as a document and opened in the Studio.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { completeExamples, installWritingSkill, readPageState, type PageState } from "../shared/writingSkillExamples";
import { openWalk, TIMEOUT_MS, until } from "./bench";

const repository = path.resolve(__dirname, "../../..");

// @tests_req StRS-MDOKFSTUDIO-DELIV-001#S1
test("an agent's document written from the installed writing skill is shown without a failure", async (t) => {
  const started = Date.now();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "studio-walk-plugin-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));

  // Step 1: the agent installs the plugin; from here on only the installed copy is read.
  const skill = installWritingSkill(repository, home);
  // Step 2: it opens the skill and takes its examples.
  const examples = completeExamples(skill);
  assert.ok(examples.length > 0, "the installed skill holds no complete example");
  t.diagnostic(`${examples.length} complete examples read from the installed writing skill`);

  // Step 3: each one is written as a document with its files, and opened in the Studio.
  for (const example of examples) {
    const walk = await openWalk(t, { files: { ...example.files, "plan.md": example.text }, open: "plan.md" });
    if (!walk) return;
    const seen: PageState[] = [];
    await until(`${example.name}: every diagram, chart and picture`, async () => {
      seen[0] = await walk.page.evaluate(readPageState);
      return seen[0].errors.length > 0 || (seen[0].pending.length === 0 && seen[0].drawn >= example.drawings);
    }).catch((error: unknown) => assert.fail(`${String(error)} Last seen: ${JSON.stringify(seen[0])}`));
    const state = seen[0]!;
    assert.deepEqual(state.errors, [], `${example.name}: the page shows a failure`);
    assert.ok(state.text + state.drawn > 0, `${example.name}: the page shows nothing`);
    const problems = [...walk.host.problems.values()].flat().map((problem) => problem.message);
    assert.deepEqual(problems, [], `${example.name}: the host lists a problem`);
    await walk.close();
  }
  t.diagnostic(`${examples.length} documents shown in ${Math.round((Date.now() - started) / 1000)} s (time limit of one wait: ${TIMEOUT_MS} ms)`);
});
