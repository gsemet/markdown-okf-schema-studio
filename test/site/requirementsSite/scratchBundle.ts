import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { EXTENSION_ROOT } from "../../reportPaths";

/**
 * A scratch requirements bundle (a project of one area, a few use cases and behaviours, a source file and a test file that
 * carry the markers) written into a temporary folder, and the run of okfreq on it with the arguments of the `requirements-chunks`
 * recipe of the justfile. The tests of `okfreqChunks.test.ts` read what okfreq writes; the project's own `requirements/`
 * is never touched.
 */

export type CoverageMode = "linked-swrs-and-validation-test" | "linked-swrs-and-acceptance-paths";

/** One path of a use case: its title, its states, and the behaviour (SwRS number) and verb that lead from a state to the next. */
export interface ScratchPath {
  readonly title: string;
  readonly states: readonly string[];
  readonly steps: readonly (readonly [swrs: string, verb: string])[];
}

export interface ScratchUseCase {
  readonly n: string;
  readonly paths?: readonly ScratchPath[];
  /** The text under `### Use case diagram`, with its fence or without; no such section when absent. */
  readonly diagramSection?: string;
  /** `acceptance_exemption: true` and its reason. */
  readonly waived?: boolean;
}

/** How the body of a scenario is written: steps, a table, or steps with a note and a table. */
export type ScenarioKind = "steps" | "table" | "mixed";

export interface ScratchScenario {
  readonly id: string;
  readonly kind?: ScenarioKind;
}

export interface ScratchBehaviour {
  readonly n: string;
  /** The number of the use case it derives from. */
  readonly parent: string;
  readonly scenarios: readonly ScratchScenario[];
  /** Exempt from markers (`annotation_exemption: true`). */
  readonly exempt: boolean;
}

export interface ScratchBundle {
  readonly mode: CoverageMode;
  readonly useCases: readonly ScratchUseCase[];
  readonly behaviours: readonly ScratchBehaviour[];
  /** The marker lines of the source file and of the test file, one entry per line (built from parts, so no marker line starts in this repository's own source). */
  readonly source?: readonly string[];
  readonly tests?: readonly string[];
}

const marker = (tag: "implements" | "tests" | "accepts", id: string): string => `// @${tag}_req ${id}`;
export const implementsMarker = (swrs: string): string => marker("implements", `SwRS-X-X-${swrs}`);
export const testsMarker = (id: string): string => marker("tests", id);
export const acceptsMarker = (id: string): string => marker("accepts", id);

const uuid = (tier: "StRS" | "SwRS", n: string): string => `00000000-0000-4000-8000-${tier === "StRS" ? "1" : "2"}${n.padStart(11, "0")}`;

function config(mode: CoverageMode): string {
  return `version: 1
tiers:
  StRS: {folder: strs, prefix: StRS-X, derives_from: [], approval_lock: true, owner_email: a@b.c}
  SwRS: {folder: swrs, prefix: SwRS-X, derives_from: [StRS], approval_lock: false, owner_email: a@b.c}
id_policy: scope-prefix-sequence
strs_test_coverage_mode: ${mode}
lifecycle:
  field: req_lifecycle
markers:
  implements: '@implements_req'
  tests: '@tests_req'
  accepts: '@accepts_req'
  id_pattern: '[A-Za-z][A-Za-z0-9_-]*'
generated_fields: [derived_by, supersedes, implemented_in_files, tested_in_files, accepted_in_files, default_owner_email, status, verified]
scopes:
  x:
    title: "Area X"
    description: "A scratch area."
    id_token: X
    folder: x
    source_dirs: [src]
    test_dirs: [tests]
`;
}

function pathsText(paths: readonly ScratchPath[]): string {
  const blocks = paths.map((scratchPath, index) => {
    const lines = scratchPath.states.flatMap((state, at) => {
      const via = scratchPath.steps[at];
      return [`${at + 1}. ${state}`, ...(via ? [`   - SwRS-X-X-${via[0]}: ${via[1]}`] : [])];
    });
    return [`#### Path S${index + 1}: ${scratchPath.title}`, "", ...lines, ""].join("\n");
  });
  return `### Main paths\n\n${blocks.join("\n")}`;
}

function useCaseFile(useCase: ScratchUseCase): string {
  const paths = useCase.paths ?? [];
  const scenarios = paths.length === 0 ? "" : `scenarios:\n${paths.map((scratchPath, index) => `- id: S${index + 1}\n  title: ${scratchPath.title}\n`).join("")}`;
  const waiver = useCase.waived ? 'acceptance_exemption: true\nacceptance_exemption_reason: "Cannot be accepted automatically."\n' : "";
  const diagram = useCase.diagramSection === undefined ? "" : `### Use case diagram\n\n${useCase.diagramSection}\n\n`;
  return `---
type: StRS
id: StRS-X-X-${useCase.n}
uuid: ${uuid("StRS", useCase.n)}
title: Use case ${useCase.n}
description: "The tool SHALL do ${useCase.n}."
project: scratch
scope: x
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
user_need: "A reader needs ${useCase.n}, so that it is read."
${scenarios}${waiver}---

## Use case ${useCase.n}

### Normative behavior

The tool SHALL do ${useCase.n}.

${diagram}${paths.length === 0 ? "" : pathsText(paths)}`;
}

function scenarioText(scenario: ScratchScenario): string {
  const steps = "- GIVEN a thing\n- WHEN it is read\n- THEN it is shown\n";
  const table = "| Input | Output |\n| --- | --- |\n| a | b |\n| c | d |\n";
  const body = scenario.kind === "table" ? table : scenario.kind === "mixed" ? `${steps}- A note between the steps and the table.\n\n${table}` : steps;
  return `### Scenario ${scenario.id} (nominal): Case ${scenario.id}\n\n${body}`;
}

function behaviourFile(behaviour: ScratchBehaviour): string {
  const declared = behaviour.scenarios.map((scenario) => `- id: ${scenario.id}\n  title: Case ${scenario.id}\n`).join("");
  return `---
type: SwRS
id: SwRS-X-X-${behaviour.n}
uuid: ${uuid("SwRS", behaviour.n)}
title: Behaviour ${behaviour.n}
description: "The tool SHALL behave ${behaviour.n}."
project: scratch
scope: x
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-X-X-${behaviour.parent}
annotation_exemption: ${behaviour.exempt}
exemption_reason: ${behaviour.exempt ? '"Nothing to mark."' : ""}
scenarios:
${declared}---

## Behaviour ${behaviour.n}

### Normative behavior

The tool SHALL behave ${behaviour.n}.

${behaviour.scenarios.map(scenarioText).join("\n")}`;
}

/** Writes the bundle under `root`: the config and schemas of `requirements/`, the use cases, the behaviours and the marker files. */
export function writeScratchBundle(root: string, bundle: ScratchBundle): void {
  const write = (relative: string, text: string): void => {
    const file = path.join(root, ...relative.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  write("requirements/config.yml", config(bundle.mode));
  const schemas = path.join(EXTENSION_ROOT, "requirements", "tiers", "_schema");
  for (const name of fs.readdirSync(schemas)) write(`requirements/tiers/_schema/${name}`, fs.readFileSync(path.join(schemas, name), "utf8"));
  for (const useCase of bundle.useCases) write(`requirements/tiers/strs/x/StRS-X-X-${useCase.n}.md`, useCaseFile(useCase));
  for (const behaviour of bundle.behaviours) write(`requirements/tiers/swrs/x/SwRS-X-X-${behaviour.n}.md`, behaviourFile(behaviour));
  if (bundle.source) write("src/code.ts", `${bundle.source.join("\n")}\nexport const code = 1;\n`);
  if (bundle.tests) write("tests/code.test.ts", `${bundle.tests.join("\n")}\nexport const tests = 1;\n`);
}

/** The arguments of `okfreq generate-report` in the `requirements-chunks` recipe, and the output folder the recipe writes to. */
export function recipeArguments(): { readonly command: string; readonly args: readonly string[]; readonly out: string } {
  const lines = fs.readFileSync(path.join(EXTENSION_ROOT, "justfile"), "utf8").split(/\r?\n/u);
  const start = lines.findIndex((line) => line === "requirements-chunks:");
  if (start < 0) throw new Error("The justfile has no `requirements-chunks` recipe.");
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (!/^\s/u.test(line)) break;
    body.push(line.trim());
  }
  const generate = body.filter((line) => line.includes("generate-report"));
  if (generate.length !== 1) throw new Error(`The recipe \`requirements-chunks\` has ${generate.length} \`generate-report\` commands, one is expected.`);
  const [command = "", args = ""] = (generate[0] ?? "").split(" generate-report ");
  const tokens = args.split(/\s+/u).filter(Boolean);
  const out = tokens[tokens.indexOf("--html-chunks") + 1] ?? "";
  return { command, args: tokens, out };
}

/** The command that runs okfreq as the project runs it (`STUDIO_OKFREQ` of the justfile, else uv, never a global install). */
function okfreqCommand(): readonly string[] {
  const override = process.env.STUDIO_OKFREQ;
  if (override) return override.split(/\s+/u).filter(Boolean);
  return ["uv", "run", "--no-sync", "--project", EXTENSION_ROOT, "--group", "requirements", "okfreq"];
}

export interface OkfreqRun {
  readonly status: number | null;
  readonly output: string;
  /** Set when okfreq could not start at all (for example `uv` is not installed). */
  readonly spawnError?: string;
  /** The folder okfreq was asked to write the chunks to. */
  readonly out: string;
}

/** Runs `okfreq generate-report` on the scratch project `root` with the arguments of the recipe, the output folder being `<root>/out`. */
export function runOkfreq(root: string): Promise<OkfreqRun> {
  const recipe = recipeArguments();
  const out = path.join(root, "out");
  const args = recipe.args.map((token) => (token === recipe.out ? out : token));
  const [program = "uv", ...prefix] = okfreqCommand();
  return new Promise((resolve) => {
    const child = spawn(program, [...prefix, "generate-report", ...args], { cwd: root, windowsHide: true });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString("utf8")));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString("utf8")));
    child.on("error", (error) => resolve({ status: null, output, spawnError: error.message, out }));
    child.on("close", (status) => resolve({ status, output, out }));
  });
}

/** The HTML body of a page of the chunks a run wrote: `<out>/x/<id>/index.html`, or `<out>/index.html` for the home. */
export function chunkBody(run: OkfreqRun, id?: string): string {
  return fs.readFileSync(id === undefined ? path.join(run.out, "index.html") : path.join(run.out, "x", id, "index.html"), "utf8");
}
