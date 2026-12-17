import * as fs from "node:fs";
import * as path from "node:path";

import { EXAMPLE_SWRS_ID } from "./model";

/** The two file lists of a requirement, as its front matter writes them. */
export interface ExampleFiles {
  readonly implementedIn: string[];
  readonly testedIn: string[];
}

/** The items of the front matter list `key`, in file order. */
function listOf(frontMatter: string, key: string): string[] {
  const block = new RegExp(`^${key}:\\r?\\n((?:- .*\\r?\\n)+)`, "mu").exec(frontMatter)?.[1] ?? "";
  return block.split(/\r?\n/u).filter((line) => line.startsWith("- ")).map((line) => line.slice(2).trim());
}

/**
 * The file lists of the real requirement file of the example under `root`: the tests read the repository as it
 * stands, so they fail by themselves when a marker moves out of a listed file.
 */
export function readExampleFiles(root: string): ExampleFiles {
  const tiers = path.join(root, "requirements", "tiers", "swrs");
  const file = fs.readdirSync(tiers).map((scope) => path.join(tiers, scope, `${EXAMPLE_SWRS_ID}.md`)).find((candidate) => fs.existsSync(candidate));
  if (file === undefined) throw new Error(`${EXAMPLE_SWRS_ID} has no requirement file under ${tiers}`);
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(fs.readFileSync(file, "utf8"))?.[1] ?? "";
  return { implementedIn: listOf(frontMatter, "implemented_in_files"), testedIn: listOf(frontMatter, "tested_in_files") };
}

/** The report JSON with the example requirement listing `files`; the other requirements and their lists stay as they are. */
export function withExampleFiles(report: string, files: ExampleFiles): string {
  const parsed = JSON.parse(report) as { requirements: { id: string; frontmatter: Record<string, unknown> }[] };
  const example = parsed.requirements.find((entry) => entry.id === EXAMPLE_SWRS_ID);
  if (example === undefined) throw new Error(`the report holds no ${EXAMPLE_SWRS_ID}`);
  example.frontmatter.implemented_in_files = files.implementedIn;
  example.frontmatter.tested_in_files = files.testedIn;
  return JSON.stringify(parsed);
}
