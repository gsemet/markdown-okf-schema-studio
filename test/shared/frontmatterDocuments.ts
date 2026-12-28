/**
 * The frontmatter documents that the two walks of a use case path share: the walk on the bench
 * (`test/walks/frontmatter.test.ts`) and the walk in a real VS Code window. No module here may need
 * `vscode`.
 */

/**
 * A document with this frontmatter block and a body long enough to take far longer to render than
 * the 300 ms after which the frontmatter table is analysed again (StRS FM-001 path S2).
 */
export function slowDocument(frontmatter: string): string {
  const sections = Array.from({ length: 160 }, (_unused, index) => [
    `## Step ${index + 1}`,
    "",
    "| Stage | Owner |",
    "| --- | --- |",
    `| build ${index + 1} | \`ci\` |`,
    "",
    "```python",
    `def step_${index + 1}():`,
    "    return True",
    "```",
    "",
  ].join("\n"));
  return `${frontmatter}\n# Procedure\n\n${sections.join("\n")}`;
}

/** The frontmatter of the document whose value is changed in the text editor (FM-001 path S2). */
export const RELEASE_FRONTMATTER = [
  "---",
  "title: Release checklist",
  "owner: platform",
  "---",
  "",
].join("\n");

/** Enough body to scroll the page. */
const PARAGRAPHS = Array.from({ length: 60 }, (_unused, index) => `Paragraph ${index + 1}.\n`);

/** A field edited in place, in a page that can be scrolled (FM-005 path S1). */
export const IN_PLACE_DOCUMENT = [
  "---",
  "type: req",
  "title: Write CSV output",
  "status: draft",
  "---",
  "",
  "# Requirement",
  "",
  ...PARAGRAPHS,
].join("\n");

export const IN_PLACE_SCHEMA = [
  "type: object",
  "properties:",
  "  type:",
  "    type: string",
  "  title:",
  "    type: string",
  "  status:",
  "    type: string",
  "    enum: [draft, active]",
  "",
].join("\n");

/** A key renamed between a comment above it and a comment at the end of its line (FM-006 path S1). */
export const RENAME_DOCUMENT = [
  "---",
  "type: req",
  "title: Write CSV output",
  "status: draft",
  "tags:",
  "- alpha",
  "- beta",
  "# The short abstract of the requirement",
  "summary: >- # shown in reports",
  "  When export is requested, the service SHALL write the report",
  "  as CSV.",
  "---",
  "",
  "# Requirement",
  "",
  "Body paragraph that must stay untouched.",
  "",
].join("\n");

/** A field added from an open field editor (FM-006 path S2). */
export const POSITION_DOCUMENT = [
  "---",
  "type: req",
  "note: hello",
  "title: Requirement F1",
  "status: draft",
  "owner: platform",
  "---",
  "",
  "# Requirement",
  "",
  "Body text.",
  "",
].join("\n");

export const EDGE_TITLE = "title: Brake release detection # trailing comment";

/** Comments, quoted values, folded and literal blocks and lists around one edited value (FM-007 path S1). */
export const EDGE_DOCUMENT = [
  "---",
  "# Leading comment that must survive edits",
  "type: req",
  EDGE_TITLE,
  "code: \"BR-7\" # quoted",
  "summary: >-",
  "  A folded summary that spans two source lines",
  "  and must stay folded after unrelated edits.",
  "notes: |",
  "  Line one of a literal block.",
  "  Line two keeps its break.",
  "priority: 3",
  'tags: [braking, safety, "with: colon"]',
  "owner:",
  "  name: Ada",
  "  team: Chassis",
  "---",
  "",
  "# Frontmatter edge cases",
  "",
  "Body paragraph that must stay untouched.",
  "",
].join("\n");

export const EDGE_SCHEMA = [
  "type: object",
  "properties:",
  "  type:",
  "    type: string",
  "  title:",
  "    type: string",
  "additionalProperties: true",
  "",
].join("\n");

/** A link field that names a missing file (FM-004 path S2). */
export const LINK_PROBLEM_DOCUMENT = [
  "---",
  "type: req",
  "title: Broken link",
  "implemented_in_files:",
  "- missing.py",
  "---",
  "",
  "# Requirement",
  "",
  ...PARAGRAPHS,
].join("\n");

export const LINK_PROBLEM_SCHEMA = [
  "type: object",
  "required: [type, title]",
  "properties:",
  "  type:",
  "    type: string",
  "  title:",
  "    type: string",
  "  implemented_in_files:",
  "    type: array",
  "    items:",
  "      type: string",
  "      x-okf-link: { resolution: document-relative, syntax: plain }",
  "",
].join("\n");
