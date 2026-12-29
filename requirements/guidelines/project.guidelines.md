# Project requirements guidelines

This file specializes the shared okfreq guidelines of this folder for this project.

## The bundle stays a native OKF v0.2 bundle

`requirements/tiers/` is read by plain OKF consumers, not only by okfreq. okfreq (okf-schema 0.17
or later) projects its vocabulary onto OKF fields on `okfreq update-coverage` and `okfreq lint`,
run by `just requirements-update` and checked by `just requirements-lint`. The schemas of
`tiers/_schema/` declare the projection:

- The okfreq lifecycle field is `req_lifecycle` (`lifecycle.field` in `config.yml`). Its
  `x-okf-status-projection` mapping generates the OKF `status`: `draft` is `draft`, `proposed`
  and `approved` are `stable`, `deprecated` and `superseded` are `deprecated`.
- An owner approval (`approved_by`, `approved_at`, an ISO 8601 datetime with a UTC offset) is
  also generated as an OKF `verified` event `{by: human:<approved_by>, at: <approved_at>}`.
- Each field whose `x-okf-link` carries a `link-projection` label (`derives_from`, `derived_by`,
  `depends_on`, `superseded_by`, `supersedes`, `relates_to`) is generated as a group of Markdown
  links in a `### Links` section at the end of the body, between `<!-- okf:links:start -->` and
  `<!-- okf:links:end -->`. Only resolutions inside the bundle (`filename-stem`,
  `bundle-relative`) can be projected.

Never hand-edit `status`, `verified` or the Links block; change `req_lifecycle`, the approval,
the relations or the schema annotations and run `just requirements-update`.

## Log headings

A heading of `tiers/log.md` is exactly `## YYYY-MM-DD`, newest first, one per date. The topic of
an entry goes in a `### Topic` sub-heading under its date, never in the date heading.

Parallel changes each add their entries as usual: `.gitattributes` marks the log `merge=union`, so a
rebase takes the lines of both sides without a conflict. After a rebase and before the push, run the
command below and include what it changes in the commits being pushed (in a stack, for each rebased
branch):

```bash
uv run --no-sync --group requirements python scripts/requirements_log.py requirements/tiers/log.md
```

It merges repeated dates and puts them back in order (`just requirements-lint` fails while the log is
out of shape). It is the first command of `just requirements-update`, whose whole run is not needed
for this step. A line that both branches edited keeps both versions, and identical lines that two
entries add at the same place (for example the same last line, `- No requirement changes.`) can be
kept only once, with no message: after a rebase, read the log's new entries against both branches and
fix them by hand.

## Main paths of a StRS

A StRS describes a whole use case: A, then B, then C gives D. Testing every way through it end to
end is too combinatorial; its SwRS are the options at each state, each tested on its own. A StRS
therefore carries a `### Main paths` section that names the main paths through the use case, step
by step, each step backed by the SwRS that moves the user to the next state.

```markdown
### Main paths

#### Path S1: <short name of the path>

1. <state, in the reader's words>
   - SwRS-<ID>: <what moves the reader to the next state>
   - Option SwRS-<ID> (<nominal|boundary|refusal>): <another thing that can happen here>
2. <next state>
   ...
3. <final state: the result the user wanted>

#### Path S2: <name>

1. <a state already named in path 1, same words: the paths join there>
   - SwRS-<ID>: ...
2. <final state>
```

- A path heading is `#### Path S<n>: <name>`, numbered S1, S2, S3 in order: the id is how a test
  names the path (`@tests_req StRS-<ID>#S<n>` or `@accepts_req StRS-<ID>#S<n>`, see "Benches").
- The frontmatter declares the same paths in `scenarios:`, one entry per path heading, with the same
  id and the name as `title` (the two keys of an entry are `id` and `title`; the list is never
  empty). An id is never reused, and a path keeps its id when another one is removed:

  ```yaml
  scenarios:
  - id: S1
    title: <short name of path S1>
  - id: S2
    title: <name of path S2>
  ```

- A state is the same state in every path when its text is the same.
- The first bullet without `Option` is the step to the next state; it is drawn on the path.
- `Option` bullets are the other outcomes at that state; the scenario kind in brackets, when
  given, picks the scenarios of the SwRS that this option covers.
- The last state of a path has no bullet.
- A SwRS that derives from the StRS and appears in no path is read as "also serves this need"; it
  is not written in the StRS.
- Every in-force StRS has at least one path, with no exception, so it has the section and its
  `scenarios:`. A StRS whose SwRS do not follow one another still names a short path to the result
  the user wants. Keep the paths few: usually one or two, more only when the use case has more main
  ways through (StRS-MDOKFSTUDIO-WORK-009 has four).
- Every cited SwRS exists, is active (`req_lifecycle` is `draft`, `proposed` or `approved`, not
  `deprecated` nor `superseded`; a `draft` SwRS may be cited) and has that StRS in its
  `derives_from`, or is listed in that StRS's `depends_on` (a shared rule the use case relies on).
- A shared rule that many StRS rely on is cited with `depends_on` rather than derived by every StRS
  that relies on it.
- Paths state what the extension does today, like the rest of the requirement; a step never
  describes behaviour that no cited SwRS specifies.
- The section is authored text: it sits after the last authored section of the StRS (usually
  `### Rationale and constraints`) and before the generated `<!-- okf:links:start -->` block. When
  the StRS also carries a `### Use case diagram` (next section), the diagram comes just before
  Main paths, so Main paths is the last authored section.
- `just requirements-lint` runs `scripts/check_main_paths.py`, which verifies the cited SwRS, and
  that every path declared in `scenarios:` has under its heading at least one numbered state and one
  step (an `Option` bullet is not a step). It verifies neither the wording of states, the kind in
  brackets nor the rest of the shape of the list. Its last line is
  `main paths: <n> StRS checked, <m> SwRS citations, all valid`, where `<n>` counts the StRS that
  have a section.

## Use case diagram of a StRS

A StRS may carry a small diagram that a reader sees at once: who takes part and what happens. The
same Mermaid text is drawn by GitHub on the Markdown file and, at site build time, on the use case
page of the requirements site.

- The section is an authored `### Use case diagram` heading holding exactly one
  ```` ```mermaid ```` fence and nothing else but an optional one-line caption sentence.
- It sits after the last authored section (usually `### Rationale and constraints`) and before
  `### Main paths`; never inside nor after Main paths, because okfreq's report and
  `scripts/check_main_paths.py` end that section at the next `### ` heading.
- The kind is chosen per StRS by what explains it best: `sequenceDiagram` by default (the writer,
  the preview, VS Code, the file); `flowchart` with one node per role when several roles take part
  (an actors diagram); `stateDiagram-v2` for a mode (edit on or off).
- The section is optional in this release of the rule; a later change makes it mandatory for every
  in-force StRS, with a check.
- The diagram speaks of actors (the writer, the preview, VS Code, the file), never of SwRS: no
  SwRS ID in a diagram, so it does not compete with the Main paths map.
- PlantUML is not allowed: GitHub does not render it.
- `okfreq` validates the section with no error. GitHub rendering of the fence: checked on a GitHub
  branch preview, GitHub draws a sequence, a flowchart and a state diagram fence natively. It uses
  its own theme (not the site's cream colours) and its own Mermaid version (checked 2026-12-02:
  12.3.0), and shows the figure in an iframe with pan, zoom and copy buttons. The layout and the
  text match the site and no label was cut. The two renderers can still differ, so a diagram can
  look different, or fail, on one side only.
- `just requirements-lint` runs `scripts/check-use-case-diagrams.mjs`, which parses every use case
  diagram with the project's Mermaid (the same extraction as the site) and fails on any parse error
  with `<path>:<line>: <StRS id>: ...` followed by Mermaid's message. Its last line is
  `use case diagrams: <n> StRS checked, all parse (Mermaid <version>)`. It parses and does not
  draw: a diagram that parses but cannot be drawn still fails only the site build.
- Ids Mermaid reserves (a participant used in a message, a node or a state with one of these names
  does not parse; the check catches others too):
  - `sequenceDiagram` (any case): `box`, `end`, `alt`, `opt`, `loop`, `par`, `and`, `else`, `rect`, `critical`, `break`, `option`, `note`, `activate`, `deactivate`, `participant`, `actor`, `create`, `destroy`, `title`, `autonumber`, `over`
  - `flowchart` (lower case): `end`, `subgraph`, `graph`, `style`, `class`, `click`
  - `stateDiagram-v2`: `state`, `note`
- On the site the diagram is drawn once, in the cream colours of the site (the site has no dark
  mode); a fence that Mermaid cannot draw fails the site build with the StRS id and Mermaid's
  message.

## Scenarios of a SwRS

Each scenario of a SwRS has a stable id, written in its body heading and declared in the
`scenarios:` of its frontmatter:

```yaml
scenarios:
- id: S1
  title: Report present
- id: S2
  title: Old address
```

```markdown
### Scenario S1 (nominal): Report present

- GIVEN <the starting state>
- WHEN <the action>
- THEN <the observable result>

### Scenario S2 (nominal): Old address

...
```

- The heading is `### Scenario S<n> (<kind>): <title>`, the kind being `nominal`, `boundary`,
  `refusal` or `failure`; a scenario without a kind is `### Scenario S<n>: <title>`. This project
  form **overrides** the `### Scenario S<n>: <title>` of the shared guideline
  (`requirements.guidelines.md`): for this project, this file ranks above it. The requirements site
  shows the kind, and an `Option` bullet of a main path picks the scenarios of that kind.
- `scenarios:` has one entry per heading, with the same id; `title` is the text after the colon.
- Ids start at `S1`, in body order. An id is never reused, and a scenario keeps its id when another
  one is removed.
- Only an in-force SwRS that is not exempt declares `scenarios:`. A retired SwRS (`deprecated`,
  `superseded`) or an exempt one declares none, and a marker on it has no fragment.

## Scopes

The bundle has 13 scopes, one folder each under `requirements/tiers/strs/` and `requirements/tiers/swrs/`;
the scope id is the folder name and its token is the one in the identifier. They are not the e2e
groups of `test/shared/e2eGroups.ts` (the groups name the visual scenarios, their captures and the
acceptance shards).

| Scope | Token | Holds | Does not hold |
| --- | --- | --- | --- |
| `gfm` | GFM | How the constructs of the GFM spec 0.29 (CommonMark included) and the extras GitHub documents (alerts, footnotes) render, fenced code blocks included; checked against representative examples of the GFM spec 0.29-gfm, known deviations listed | Any syntax GitHub does not render; editing behaviour; display settings of the Studio |
| `markdown-extensions` | MDEXT | The Studio's own Markdown syntax inventions (radio lists, colour spans, legacy bold alert markers, checkboxes outside list items, ...) and their rendering and interaction | GFM and MyST constructs |
| `myst` | MYST | MyST directives and roles, admonitions, figures, maths, list-table and `{table}` rendering, the code directive (caption, file name, line numbers, emphasis) | GFM constructs |
| `diagrams` | DIAG | Mermaid, PlantUML, charts, Excalidraw, draw.io | - |
| `frontmatter` | FM | The properties table, schema discovery and validation, field editors | - |
| `preview` | PREVIEW | The preview around the content: layout and width, theme and zoom, toolbar, outline, navigation, find, links, export, the Studio's own styling of the content (for example the tints of a table) and the display settings of the content (for example the line numbers of code blocks by the Studio's setting) | Syntax rendering; editing |
| `editing` | EDIT | Edit mode, block editors, write-back, edit bar, slash menu, palette modes and forms, ticking a checkbox from the preview (the use case) and ticking a task-list item | Table editing |
| `tables` | TABLE | Editing a table, each SwRS naming the form it covers (pipe table, list-table, any form) | Table rendering |
| `review` | REVIEW | Comment threads, TODO notes, change bars, diffs, picture frames | - |
| `workspace` | WORK | Opening, the source/Studio pair, settings, sync, coexistence in VS Code | The embedded web Studio |
| `trust` | TRUST | Sanitizer, CSP, Restricted Mode, resource policy | Packaging of the VSIX |
| `embed` | EMBED | The Studio embedded in a web application: the host contract and what it shows | - |
| `delivery` | DELIV | The project around the product: requirements site, CI, release, writing skill, packaging | Any product behaviour |

- A syntax scope (`gfm`, `markdown-extensions`, `myst`, `diagrams`) holds how a construct renders; a
  product-area scope holds what the Studio does with it. Standard CommonMark rendering and fenced
  code blocks are `gfm`, the code directive is `myst`, and a display setting of the Studio that
  changes how any content shows (for example the line numbers of code blocks) is `preview`.
- A table renders in the syntax scope of its form (a pipe table in `gfm`, a list-table or a `{table}`
  in `myst`); editing a table is `tables`, each requirement naming the form it covers.
- Ticking a checkbox from the preview (the use case) and ticking a task-list item are `editing`;
  ticking any other checkbox (a table cell, a paragraph, a directive body) is `markdown-extensions`.
- A process or project requirement (site, CI, release, writing skill, packaging) goes to
  `delivery`, never to a product scope; it follows the same forms. `delivery` is not a product area:
  the requirements site shows it apart from the area cards.

## GFM conformance note

The `gfm` scope holds only the GFM specification 0.29 (CommonMark included) and the extras GitHub
documents. The parser is checked against representative examples of the GFM spec 0.29-gfm, known
deviations listed: a few examples of each extension section (tables, strikethrough, extended
autolinks, task list items, tagfilter) are rendered by the Studio and compared by structure with the
HTML the spec expects, by `test/core/render/gfmSpecExamples.test.ts`. The list of the known
deviations is
[test/core/render/gfm-spec-examples/deviations.json](../../test/core/render/gfm-spec-examples/deviations.json);
it is the only source, and the test fails on an unlisted mismatch. The requirements specify what the
project adds or changes. The deviations listed today, with the requirement that specifies each:

- the content of a task list item is wrapped in a paragraph, which the spec does not have in a
  tight list (no requirement);
- an unclosed `<strong>` or `<em>` ends with its paragraph, where the spec lets it run on into the
  next block (`SwRS-MDOKFSTUDIO-GFM-017`, example 657: the disallowed tags are shown as text, only
  the closing of the formatting differs).

## Identifiers

An identifier is `<tier>-MDOKFSTUDIO-<TOKEN>-NNN`, the token being that of the scope (see
"Scopes"). It is created with `okfreq new`. A requirement that changes scope later gets a new id by
`okfreq supersede`, never by a hand rename.

In December 2026 the bundle had a clean start, a one-time exception to "never delete a file without
`okfreq retire`" and to "ids are never reused or hand-allocated": the retired files were deleted
and every in-force id was renumbered from 001 per tier and scope by
`scripts/requirements_renumber.py`, the old tokens being reused. The rule holds again after it. An
old id in the history, the changelog or the release notes is read through the mapping
[id-mapping-2026-12.md](../id-mapping-2026-12.md).

## StRS or SwRS

A StRS is a use case an actor runs and sees; a scope usually has 3 to 8. A SwRS is one observable
behaviour with its scenarios. A project requirement (the site, CI, the release) is in `delivery` and
follows the same forms.

## Structure

A StRS has, in order: Normative behavior (the statement), Preserved stakeholder intent (the user
need in the user's words), Rationale and constraints (why the use case exists, what bounds it and
the rationale of the SwRS derived from it), Use case diagram, Main paths, then the generated Links.

A SwRS has, in order: Normative behavior (the statement), the scenarios
(`### Scenario S<n> (<kind>): <title>`, each with a kind: nominal, boundary, refusal or failure,
written as GIVEN / WHEN / THEN or an Input / Outcome table), Verification notes (method and
criteria; where implementation details go), the optional Known issues and Related requirements,
then the generated Links. A SwRS has no Rationale section (its rationale goes to its StRS, or to
its Verification notes when it is about how the behaviour is checked) and no use case diagram.

The existing texts are aligned with this structure by the rewrite change request; until then only
the examples below follow every rule.

## Actors

A StRS names one actor of the closed list in the [glossary](../../.agents/glossary/common.md):
writer, reader, reviewer, agent, host application developer, tool author (only in `delivery`), and maintainer (only in `delivery`).

## Statement

- The subject is "Markdown OKF Studio" (see the glossary), or "the page" or "the host" in a SwRS
  whose actor is the page or the host.
- One EARS sentence (When, While, Where or If ... then) with one SHALL and at most 60 words.
- Refusals, boundaries and failures are scenarios with their kind, not extra SHALLs; two distinct
  behaviours make two SwRS.
- No message name, attribute, pixel or millisecond value, and no code in a title or description:
  they go in the verification notes.

`scripts/check_requirement_wording.py --strict` (run by `just requirements-lint`) fails on a
description with no SHALL, several, or over 60 words, and warns on the other rules it can check
(title length, imperative title, code, pixel or millisecond value). The exception list
`scripts/requirement-wording-exceptions.txt` is for an approved StRS whose meaning a form-only
rewording cannot keep under the two blocking rules; each entry is named in its pull request for the
owner's review.

## User need

Nothing in the first person: "A <actor> needs <need> so that <benefit>."

## Title

Third person, present tense, subject first, no final period, at most 70 characters, no imperative
and no bare noun phrase.

## Examples to follow

These two requirements follow every rule above. The other existing texts are reworded by the
rewrite change request and are not examples until then; the parts of the six splits written by the
restructure follow the rules and sit in the bundle under their new ids (see the mapping).

A StRS (`StRS-MDOKFSTUDIO-MYST-001`, scope `myst`):

````markdown
---
title: A reader reads a MyST code directive with its file name and caption
description: When a writer previews a document with a MyST code directive, Markdown OKF Studio SHALL show the code literally, with the start line, emphasized lines, file name and caption that the directive sets.
user_need: A writer needs a code directive to point readers at specific lines and name its source, so that a listing reads in the preview as it does in published documentation.
---

## A reader reads a MyST code directive with its file name and caption

### Normative behavior

When a writer previews a document with a MyST code directive, Markdown OKF Studio SHALL show the
code literally, with the start line, emphasized lines, file name and caption that the directive
sets.

### Preserved stakeholder intent

A writer needs a code directive to point readers at specific lines and name its source, so that a
listing reads in the preview as it does in published documentation.

### Rationale and constraints

- A MyST code directive sets its start line, emphasized lines, file name and caption.
- Invalid option values fall back to the plain listing.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant S as Markdown OKF Studio
    W->>S: opens a document with a MyST code directive
    S-->>W: the code with its start line and emphasized lines
```

### Main paths
````

A SwRS (`SwRS-MDOKFSTUDIO-MYST-002`, scope `myst`):

````markdown
---
title: A MyST code block is numbered from its start value
description: When a MyST code block has the linenos or lineno-start option, Markdown OKF Studio SHALL number its lines from the start value whatever the setting says.
---

## A MyST code block is numbered from its start value

### Normative behavior

When a MyST code block has the linenos or lineno-start option, Markdown OKF Studio SHALL number its
lines from the start value whatever the setting says.

### Scenario S1 (nominal): The options win over the setting

- GIVEN a code directive with lineno-start 5 and the line numbers setting off
- WHEN the preview is rendered
- THEN the first line is numbered 5

### Scenario S2 (failure): An invalid value falls back

- GIVEN a code directive with a lineno-start that is not a number
- WHEN the preview is rendered
- THEN the code is shown without the start offset

### Verification notes

- Method: unit tests on the render pipeline output.
- Criteria: the numbers come from generated content, never from the copied text.
````

## Benches

Which marker a test of a StRS path carries depends on where the test runs. This is a convention of
this project: okfreq counts markers by their verb and knows no bench.

| Marker | The test walks the path | Where it sits | When it runs |
| --- | --- | --- | --- |
| `@tests_req <StRS-ID>#S<n>` | on the simulated VS Code host (for the walk bench, see below) | outside `test/integration/` | on every pull request |
| `@accepts_req <StRS-ID>#S<n>` | end to end in real VS Code | `test/integration/` | on every push to `main` |

- The only exceptions are the StRS whose product is not the editor. StRS-MDOKFSTUDIO-DELIV-002 (the
  release), StRS-MDOKFSTUDIO-DELIV-003 (the site), StRS-MDOKFSTUDIO-DELIV-004 (the CFM specification pages) and StRS-MDOKFSTUDIO-TRUST-006 (the built VSIX)
  take `@accepts_req` on the test closest to that product, under `test/build`, `test/security`,
  `test/site` or `test/core`. StRS-MDOKFSTUDIO-EMBED-001 (the Studio embedded in a web application)
  is tested on the test page of `test/host-web`, and takes `@accepts_req` there and on the Chromium
  tests of `test/embed` (the packed package in the sample application): its product is the browser
  host, and a web application is not a VS Code window. Every other StRS, StRS-MDOKFSTUDIO-DELIV-001 (the writing
  skill) and StRS-MDOKFSTUDIO-TRUST-005 included, is accepted in real VS Code.
- StRS-MDOKFSTUDIO-DELIV-005, StRS-MDOKFSTUDIO-DELIV-006 and StRS-MDOKFSTUDIO-DELIV-007 (the Copilot canvas)
  take `@accepts_req` on the walks of `test/embed/copilotCanvasWalks.test.ts`: the built plugin, copied to a
  folder of its own, runs its real host and its page in Chromium. A live Copilot App discovery, open and
  action walkthrough additionally checks the SDK integration; the walks do not prove it.
- StRS-MDOKFSTUDIO-DELIV-002 to StRS-MDOKFSTUDIO-DELIV-007 carry both markers on one test, because it runs
  on the product itself.
- The paths of StRS-MDOKFSTUDIO-EMBED-001 are walked twice. The test-page walks
  (`test/host-web/studioInChromium.test.ts`, run by `test:breakout` in the job `visual`) call
  `createStudio` of the web host built at the head, over files in memory, and carry `@tests_req` and
  `@accepts_req`. The packed walks (scenarios 4, 5, 7 and 11 of `test/embed/editing.test.ts`, job
  `embed`) run the sample application, built by Vite against the packed package, and carry
  `@accepts_req`. In both:
  - The reader acts only in the frame of the Studio, by real clicks and key presses: no `fill`, no
    scripted `blur()` and no scripted selection.
  - The application is played by the test. It acts only through the public API (`createStudio`, then
    `setText`, `setMode` and `dispose` of the instance) or through the sample's own controls, and it
    learns the result only from `onChange` and its own page.
  - A walk posts no page message, reads or calls no session and fakes no answer. It neither slows
    nor replaces the page's clock: when a step needs a text typed and not yet saved and the autosave
    went first, the walk types another text and tries again, a few times at most.
- Substitutes stand for what a test cannot run, on the paths named here only: the test supplies the results of the
  GitHub jobs, and a bare repository on disk the remote, for DELIV-002 only; copying the plugin's files
  stands for the install, and a stand-in replaces Copilot's SDK, for DELIV-001 and DELIV-005 to 007 only.
- The walk bench (`test/walks/bench.ts`) is where a StRS path is **tested** on the simulated VS Code
  host: a Chromium page driven by the real preview session, render, sanitizer, page builder, content
  security policy and built page, over memory ports with the capabilities of VS Code. The walks of a
  scope are in `test/walks/<scope>.test.ts`, or `test/walks/<scope>-<part>.test.ts` when one file
  would be too long. A document a walk shares with a walk in real VS Code is in
  `test/integration/fixtures/acceptance/<group>/`, where both open it. The delivery walk opens the
  examples of the writing skill instead, as its walk in real VS Code does.
  `npm run test:walks` runs them, in the visual job `visual-3`.
  - A walk acts only as the user does: it opens a document, clicks, presses a key or types in the text
    editor beside the preview. It posts no page message, calls no controller and fakes no answer of the
    host, except for the simulated render failure below.
  - The bench stands for VS Code's webview and workbench only: the save key, the keys VS Code binds
    while a text box is edited (undo and redo among them), the undo history of the document, the user
    settings, the file dialog, a preview opened again and a shown document that becomes the active
    editor. It reads the key bindings of `package.json`, hears the key and runs the command; the save
    key is a binding that the page never posts. The walks in real VS Code prove the bindings
    themselves, the save key's in a Restricted Mode window.
- An act the writer makes outside the page, and a state set before the walk, are simulated inputs:
  the rule of the walks allows them. On the walk bench they are a changed file, a changed user
  setting, an engine that is not there (the bench does not serve one named file of `out/bundle/`,
  which stays on the disk), the file picked in the file dialog, an undo asked for in the text editor
  and what another program copied to the clipboard. In real VS Code each is made for real: the file
  changes on the disk, the setting in the user settings, and the engine's file is deleted from the
  installed copy of the built VSIX, a throwaway one. Every step after them goes through the product.
- The walks of the workspace scope run on the window in memory (`test/walks/vscodeWindow.ts`): VS Code's
  editor groups, tabs, layout, group locks, text editors, webviews, settings, files, folders and window
  reload, around the real activation of the extension. Only the `vscode` module is in memory; the host
  adapter, the session, the render, the built page (in Chromium) and the files are the real ones.
  - What a walk does on that window is **simulated input**: open or close a file or a tab, split, move
    the cursor, type, scroll a text editor, run a command of the palette, open a search result, change a
    setting, write or delete a file, remove a workspace folder, reload. The page takes real clicks, keys
    and the mouse wheel. A walk calls no activation, preview manager or session, posts no page message
    and sets no test hook.
  - A behaviour the window has for VS Code's workbench carries a comment that names the real-window test
    showing VS Code doing the same. A behaviour that no real-window test shows does not belong there.
- The walks of the review scope that rename a document or read Git run on that window too: it reports a
  rename as the Explorer does (`test/integration/commentAnchors.test.ts`), and once the walk commits, it
  has the built-in Git extension, whose answers are the output of `git` on a repository in the walk's
  folder (`test/integration/realWindowGaps.ts`, the incoming changes).
- Path S1 of StRS-MDOKFSTUDIO-REVIEW-008 has a coding agent as its second actor, which no page shows: the
  test that marks it `@tests_req` sits with the unit tests
  (`test/core/comments/reviewSkillReply.test.ts`) and plays the agent with the commands the review skill
  gives, on a real file, then shows the file as Studio reads it. Its acceptance walks a real window and
  plays the agent the same way. No other path is walked so.
- One test may also carry both markers when the product is the built VSIX: path S1 of TRUST-006 is walked
  once, in `test/security`, with `@tests_req` and `@accepts_req`.
- Path S1 of StRS-MDOKFSTUDIO-PREVIEW-003, on the walk bench and in its acceptance, simulates the
  render failure with `setRenderOverrideForTests`: no committed text is kept as one that fails to
  render, since a renderer fix would make it render.
- One exception to the rule of the walks is path S2 of StRS-MDOKFSTUDIO-TRUST-005: the test that
  marks it `@tests_req` sits in `test/security` and reads the built VSIX as the Extensions view does;
  its acceptance walks the real view. The exception holds for that path only.
- Path S1 of StRS-MDOKFSTUDIO-WORK-007 (the settings of the extension) has no walk on a bench: VS Code
  draws the settings editor. The test that marks it `@tests_req` sits in `test/security` and reads the
  manifest of the built VSIX; its acceptance walks the real settings editor. The exception holds for
  that path only.
- `@accepts_req` never targets a SwRS, and no `@tests_req StRS-...` sits under `test/integration/`:
  a walk in real VS Code is an acceptance.
- `just check-markers` holds these placement rules. Its list of exceptions is
  `ACCEPTANCE_OUTSIDE_VSCODE` in `scripts/check-marker-companions.mjs`; it and this section change
  together.
- The acceptance walks in real VS Code sit in
  `test/integration/acceptance/<group>[.<kind>].acceptance.ts`, `<group>` being an e2e group. The CI
  job `acceptance` runs one shard (`just ci-acceptance <group>`) for each group that has such a
  file; at present those are `rendering-core`, `code-blocks`, `gfm`, `myst`, `diagrams`,
  `frontmatter-schema`, `layout-width`, `theme-zoom`, `toolbar-navigation`, `block-editing`, `palette-slash`,
  `table-editing`, `review-annotations`, `lifecycle-sync` and `trust-security`.
- The StRS coverage mode of `requirements/config.yml` is `linked-swrs-and-acceptance-paths`. `just
  requirements-lint` (`scripts/check_scenario_coverage.py`) refuses a declared path of a StRS with no
  `@tests_req` or no `@accepts_req`, unless the StRS is waived (`acceptance_exemption: true` with its
  reason), a StRS that declares no path, and a declared scenario of a SwRS with no `@tests_req`, unless the
  SwRS is exempt (`annotation_exemption: true` with its reason). It has no list of exceptions.
- A walk in real VS Code makes the acts and states of its path for real. The exceptions are the
  simulated render failure above and the acceptance of path S2 of StRS-MDOKFSTUDIO-PREVIEW-007:
  Playwright's `emulateMedia` sets the system's reduced-motion preference, a state set before the
  walk, and the page of the real window reacts to it itself.
- For the full picture of the test levels and what each one proves, see
  [How we test](../../docs/how-we-test.md).

## During a change

These rules hold for every change, whoever makes or checks it.

### Requirements traceability

Every change, no exception. A change is incomplete when a behaviour change has no SwRS update, or
a touched requirement lacks its `@implements_req` or a `@tests_req` at each test, or
`just requirements-update` was not run. The agent that makes the change updates the SwRS and the
markers in the same change: `@implements_req <ID>` next to the implementation **and**
`@tests_req <ID>` next to **each** test that checks it, for every touched leaf requirement;
`just requirements-update` run and its generated files committed; a dated entry in the bundle's
`tiers/log.md`; a refactor moves the markers with the code. Never leave a touched requirement
without a source or a test link.

Before the PR is opened, the agent that opens it (for a stack, per branch) runs the check as CI
runs it (`okfreq validate --check-links --project-root .` and coverage with CI's okfreq version);
a gap is fixed before the PR opens. The PR body's Tests section lists the requirement IDs added or
changed with their source and test files.

- A change that adds a path to a StRS adds its walk (`@tests_req <StRS-ID>#S<n>`) and its acceptance
  (`@accepts_req <StRS-ID>#S<n>`), and a change that adds a scenario to a SwRS adds its test, in the same
  pull request: `just requirements-lint` fails otherwise. A waiver of a StRS needs the owner's agreement,
  one use case at a time.
- A change to a marker verb, to the bench convention, to the commands of `just requirements-lint`
  or to `strs_test_coverage_mode` updates `docs/how-we-test.md` in the same change.

### Marker placement

A marker links a requirement to the code or test that carries it, so it sits at that code point,
never in a list on a file header or a constant. `just check-markers` (part of `just check`) holds
the rules below; the definition comes first.

> **Marker block**: the requirement markers that sit together with no line of code between them.
> Several one-ID marker comments above one declaration or one test form one block, even when blank
> lines or prose comment lines (a JSDoc, an explanation) separate them; only a code line ends a
> block. A block names at most 3 distinct requirement IDs. To mark more, put each marker at the
> code or test it names: on another declaration, or inside the test body that checks it.

- **A source marker on every SwRS.** An in-force SwRS (`draft`, `proposed`, `approved`) that is not
  exempt (`annotation_exemption` is not `true`) has an `@implements_req` in a source directory
  of `requirements/config.yml`. No baseline.
- **At most 3 IDs per marker block**, in every file under the source and test directories.
- **A companion names its target.** A companion marker file is a tracked file under `src/` or
  `test/` named `*.markers.ts` or holding a `// Companion of: <path>` line: it holds markers that
  cannot live in the file they belong to (the host), only comment lines and `export {};`. Each of
  its marker lines is `// @tests_req <ID> — <scenario>` or `// @implements_req <ID> — <code point>`
  (an em dash between spaces, then a name): the scenario that checks the ID, or the function,
  constant, module or build entry that implements it. The name occurs as text in the host file or
  in a file directly in the host's folder. A companion whose lines are all named is not held to the
  cap of 3.
- **The baseline** `scripts/marker-baseline.json` freezes the offenders that existed when the gate
  started (`blocks`: files with an over-limit block; `unnamedCompanionLines`: companions with
  unnamed lines). An entry may only shrink: when a file improves, lower the entry with
  `node scripts/check-marker-companions.mjs --update` (the check says so), which also removes the
  entries that reached 0. A new marker list over 3 IDs or a new unnamed companion line is never
  added to the baseline: put the markers at their code or tests.

### Scenario and path markers

okfreq 0.18 declares the scenarios of a SwRS and the paths of a StRS, and a marker names the one it
checks. `just check-markers` holds these rules (`fragment-undeclared`, `fragment-required`,
`fragment-unexpected`, `implements-fragment`, `accepts-placement`, `accepts-on-swrs`,
`strs-tests-in-integration`):

- A SwRS declares its scenarios (see "Scenarios of a SwRS") and a StRS its paths (see "Main paths
  of a StRS"), both in the `scenarios:` of their frontmatter.
- A test names the scenario it checks with `@tests_req <SwRS-ID>#S<n>`, one marker line per
  scenario (a test that checks two scenarios has two lines). A test that exercises no declared
  scenario has no marker for that SwRS: never pick a fragment by guess, the scenario stays
  uncovered and is reported as such.
- A `@tests_req` or `@accepts_req` marker on a requirement that declares `scenarios:` has a
  fragment, and the fragment names a declared id.
- A StRS path walked end to end in real VS Code, under `test/integration/`, is
  `@accepts_req <StRS-ID>#S<n>`. Only DELIV-002, DELIV-003, DELIV-004 and TRUST-006 may sit under `test/build`,
  `test/security`, `test/site` or `test/core`, and EMBED-001 under `test/host-web` or `test/embed`. `@accepts_req`
  never targets a SwRS, and no `@tests_req StRS-...` sits under `test/integration/` (see "Benches").
- `@implements_req <SwRS-ID>` has no fragment: the code implements the requirement as a whole.
- A marker on a requirement that declares no `scenarios:` has no fragment either.
- The 3-ID cap of a marker block counts requirement IDs: the fragments of one ID count once.

### Approved requirements

Before the change starts, the requirements the change would alter are listed: every `approved`
requirement it would change (normative statement, scenarios, criteria, deprecation, supersession)
with its owner (`owner_email`, else `default_owner_email`). The owner is asked explicitly whether
they agree, and the answer is recorded in the change's specification. No agreement: the change does
not touch those requirements. With agreement, the author sets `approved_by` to the owner's email and
`approved_at` to the current date and time with its UTC offset (ISO 8601, for example
`2026-10-28T09:00:00+01:00`), the PR body lists those requirements under "Approved requirements
changed", and the agent that opens the PR requests the owner's review on the PR. Nobody approves a
requirement, nor changes an approved one, without that recorded agreement; `okfreq validate` fails
on an approved requirement without `approved_by` and `approved_at`. New requirements delivered with
their code are created `proposed` (`okfreq new … --lifecycle proposed`), never `draft`.
