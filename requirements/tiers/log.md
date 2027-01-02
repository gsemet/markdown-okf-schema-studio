# Update Log

## 2027-01-02

### A typed text value stays the text typed: SwRS-MDOKFSTUDIO-FM-025 S6, S7, S8

Reason: CR-775. Without a declared type, a string was edited in the YAML box, so the typed text was read as YAML: it was cut at a "#", or became a mapping, a number or a refused value, with no message in the first three cases. No approved requirement changes.

- SwRS-MDOKFSTUDIO-FM-025 (proposed): description and normative behaviour name a string in a field with no declared type, with or without a schema; S6 covers only values that are not text; S8 added; known issues for an empty value and for a schema object field that holds a string.
- Verification: test/page/fmtableReqFrontmatter.requirements.test.ts.

### One page for a first render: SwRS-MDOKFSTUDIO-WORK-011 S8, PREVIEW-027 S10

Reason: CR-768. A file watcher event of the shown file, or a colour theme change, before the first page was assigned queued a second render of the same text. It was assigned as a second full page while the first was loading, and the webview of VS Code can keep that page hidden. A theme change after the first page is assigned and before it is ready still assigns a second page. No approved requirement changes.

- SwRS-MDOKFSTUDIO-WORK-011 (proposed): S8, an event of the shown file before the first page queues no second render while that page is on its way. It is held, and renders once if no page comes (the build or the show failed) and no newer render is on its way; not after a document switch, a lost source or a closed preview.
- SwRS-MDOKFSTUDIO-PREVIEW-027 (proposed): S10, a theme change before the first page queues no second render; the first page carries the new theme. It renders later only as S8 of WORK-011 states.
- Verification: test/host/firstRender.test.ts.

### Edit in the diagram tooltip, label edited in its place: SwRS-MDOKFSTUDIO-EDIT-142, EDIT-143, REVIEW-091

Reason: CR-771. A reader who picked an element saw no way to edit its text, and the field looked like a form laid over the diagram. No approved requirement changes.

- SwRS-MDOKFSTUDIO-EDIT-142 (proposed): S10 and S11 say that the toolbar of the preview covers neither the buttons of the tooltip nor the field.
- SwRS-MDOKFSTUDIO-EDIT-142 (proposed): description and normative behaviour name Edit; S1 updated; S10 and S11 added.
- SwRS-MDOKFSTUDIO-EDIT-143 (proposed): S1 and S6 say what the tooltip offers on a diagram of a file.
- SwRS-MDOKFSTUDIO-REVIEW-091 (proposed): S2 gets Edit and its hint beside Comment.
- Verification: test/page/diagramTextEditInChromium.test.ts, test/page/diagramFileTextEditInChromium.test.ts, test/visual/diagramPickScenarios.ts and test/integration/realInput/diagramTextEdit.ts.

## 2027-01-01

### Visual part 4 runs three PlantUML page tests: SwRS-MDOKFSTUDIO-DELIV-035 S5

Reason: CR-769. The job `visual` (part 1) neared its 12 minute limit and was cancelled on some runs. No approved requirement changes.

- SwRS-MDOKFSTUDIO-DELIV-035 (proposed): S5, the page tests of the PlantUML element pick, ties and diagrams drawn by the host run in part 4 (`test:breakout-4`) and no longer in part 1.
- Verification: test/build/test_workflows.py and test/build/visualScope.test.ts.

### A press on a link keeps the focus of an open editor: SwRS-MDOKFSTUDIO-EDIT-033 S5

Reason: CR-767. With an editor open, a press on a link took the focus first: the editor saved and left before the click, so the link could move from under the pointer, or the click post an older render that the host drops. No approved requirement changes.

- SwRS-MDOKFSTUDIO-EDIT-033 (proposed): S5 gets the rows of the held press on a link.
- Verification: test/page/linkEditModeClick.test.ts and test/walks/preview.test.ts.

### Sample insertion, table end and nested labels: SwRS-MDOKFSTUDIO-EDIT-094, TABLE-016, TABLE-017, TABLE-018, TABLE-022, MYST-010, GFM-019, PREVIEW-002, EDIT-083, EDIT-127

Reason: CR-764. A sample could land inside or around the wrong block, a table action took the lines under a table, and a label in a footnote hid the footnotes. No approved requirement changes.

- SwRS-MDOKFSTUDIO-EDIT-094 (proposed): lines that only look like a label are text; reference definitions on several lines; footnotes under a list; longer fences of the directive around a sample.
- SwRS-MDOKFSTUDIO-TABLE-016, TABLE-017, TABLE-018, TABLE-022 (proposed): a table ends where the preview ends it; TABLE-017 lengthens the directive fence, TABLE-018 keeps a blank line under the HTML table; both take a short row, and a table indented in a definition is read whole.
- SwRS-MDOKFSTUDIO-MYST-010, GFM-019, PREVIEW-002 (proposed): a nested label stays in its block and never hides a footnote; difference from a Sphinx build and from `myst-to-html` recorded.
- SwRS-MDOKFSTUDIO-EDIT-083, EDIT-127 (proposed): with nothing selected, Code block and a new `{code-block}` directive lengthen the fences of the directives around them.
- Verification: test/page/modules/sampleInsertion.test.ts, test/page/modules/codeBlockDirective.test.ts and test/core/render/nestedTargets.test.ts.

### The text of a diagram kept in a .mmd file is edited from the preview: SwRS-MDOKFSTUDIO-EDIT-143, EDIT-142 S4, DIAG-036 S3

Reason: CR-765. CR-753 shipped the edit for diagrams written in the document and left `.mmd` files for a change of their own. No approved requirement changes.

- SwRS-MDOKFSTUDIO-EDIT-143 (proposed): new. A double-click on a box or a labelled arrow of a `.mmd` diagram writes the label in the file, saved at once, in VS Code with comments shown; the threads follow in the document as an undo step of their own.
- SwRS-MDOKFSTUDIO-EDIT-142 (proposed): S4 drops the `.mmd` case and points to EDIT-143.
- SwRS-MDOKFSTUDIO-DIAG-036 (proposed): S3 says what a double-click on an element of a `.mmd` diagram does.
- SwRS-MDOKFSTUDIO-REVIEW-091 keeps its rule: a comment never writes the diagram file.
- Verification: test/core/comments/diagramTextEdit.test.ts, test/session/diagramFileTextEdit.test.ts, test/page/diagramFileTextEditInChromium.test.ts and test/integration/realInput/diagramTextEdit.ts.

### The card templates and the requirements chunks stay out of the VSIX: SwRS-MDOKFSTUDIO-DELIV-031 S3 and S4

Reason: CR-761. A unit test leaves two card templates in `out/site-cards/`, and `just preflight` packages the VSIX from the same checkout afterwards, so the package content check refused them and `just preflight` failed. `out/requirements-chunks/` had the same gap. `.vscodeignore` now excludes both folders; the package content allowlist does not change. No approved requirement changes.

- SwRS-MDOKFSTUDIO-DELIV-031 (proposed): S3 lists `out/site-cards/**` and `out/requirements-chunks/**`, S4 the refusal of a `.vscodeignore` without either; statement unchanged.
- Verification: test/security/builtPackage.test.ts and test/security/package-contract.test.ts.

### A definition of another schema file is read, and a field named `__proto__` is shown: SwRS-MDOKFSTUDIO-FM-007 S3 and S4, FM-016 S2

Reason: CR-762. A `$ref` such as `base.schema.yaml#/$defs/x` gave the field nothing and the whole schema stopped validating; a `#/...` reference written inside another file was looked up in the main schema; a listed field named `__proto__` was missing from the link details. No approved requirement changes.

- SwRS-MDOKFSTUDIO-FM-007 (proposed): S4 is now "A definition of another file" and states the inlining, S3 covers the references that stay as written; the known issue on the JSON pointer fragment is gone, the one on a second reference is limited to a whole file, and two are new (a definition that refers to itself, an identifier declared twice).
- SwRS-MDOKFSTUDIO-FM-016 (proposed): S2 gets the row of a field named like a member of an object.
- Verification: test/core/frontmatter/schemaRefBoundary.test.ts, test/core/frontmatter/fileLinks.test.ts and test/core/frontmatter/propertiesTable.test.ts.

### The four known gaps of comments on PlantUML elements: SwRS-MDOKFSTUDIO-REVIEW-088, REVIEW-089, DIAG-006, DIAG-009, DIAG-019

Reason: CR-763. With a PlantUML JAR a box an include drew could take a thread; the built-in engine could draw a diagram as another type after its neighbour; a link of an `!if` branch not taken could take the thread of the link drawn; a participant first written after a `newpage` was drawn and not offered. No approved requirement changes.

- SwRS-MDOKFSTUDIO-REVIEW-088 (proposed): S9 and S10, the participants of later pages are boxes, and the 500 arrows are those of the first page.
- SwRS-MDOKFSTUDIO-REVIEW-089 (proposed): S5, a link of ends that a link in a branch joins; S6, the table holds for every engine, and the sentence that accepted a wrong box for a JAR is gone; a message or link in a branch with an include is in doubt.
- SwRS-MDOKFSTUDIO-DIAG-006 (proposed): S8 is new.
- SwRS-MDOKFSTUDIO-DIAG-009 (proposed): S4, the small drawing before each run.
- SwRS-MDOKFSTUDIO-DIAG-019 (proposed): S8 is new.
- SwRS-MDOKFSTUDIO-DIAG-016 and DIAG-048 were checked and are unchanged: the texts are kept for the time of a render, no other file is read and no refusal changes.
- Verification: test/core/comments/plantUmlGaps.test.ts, test/core/render/plantUmlDoubtedRows.test.ts, test/core/export/htmlExport.test.ts, test/page/modules/plantUmlTie.test.ts, test/page/modules/plantumlDiagram.test.ts, test/page/plantUmlTiesInChromium.test.ts, test/page/plantUmlDrawnByHostInChromium.test.ts, test/page/plantUmlPickInChromium.test.ts and test/walks/diagrams.test.ts.

## 2026-12-31

### A field named like a built-in member of an object is validated like any other: SwRS-MDOKFSTUDIO-FM-018 S11

Reason: CR-755. The reference validator of the parity test, ajv 8.21, corrected cases the schema interpreter had reproduced from ajv 8.20: a field named `constructor`, `toString` or `__proto__` counted as evaluated or as no duplicate, a `const` or `enum` check of a value holding `toString` or `valueOf` threw, and no keyword beside a passing `$dynamicRef` applied under `not`. The same class of names is fixed where ajv still reads an inherited member: `required`, `properties` and dependencies see only the document's own fields (the reference of the parity test now runs with `ownProperties`), a value holding `constructor` is equal to the same value, and a `$ref`, an anchor or a `format` of such a name is looked up like any other. A key `__proto__` is no longer skipped by `properties`, `patternProperties` and `dependencies` (ajv skips it), and it stays a key when the references of a schema file are resolved (it replaced the prototype of the copy, so the schema was reported invalid). No approved requirement changes.

- SwRS-MDOKFSTUDIO-FM-018 (proposed): S11 is new.
- Verification: test/core/frontmatter/schemaValidatorBuiltinNames.test.ts and test/core/frontmatter/schemaValidatorParity.test.ts.

### No field on a drawing that is out of date: SwRS-MDOKFSTUDIO-EDIT-142 S4

Reason: CR-753. After a text was written, a double-click before the new render opened a field on the old source, which could never be saved. No approved requirement changes.

- SwRS-MDOKFSTUDIO-EDIT-142 (proposed): S4 says that no field opens until the page shows the text just written; the criteria give the contrast of the field and of a refusal.
- Verification: test/page/diagramTextEditInChromium.test.ts and test/session/diagramTextEdit.test.ts.

### Part 2 of the visual stage runs the page tests of the `.puml` diagrams: SwRS-MDOKFSTUDIO-DELIV-035 S5

Reason: CR-734. Its `.puml` page tests made the CI job `visual` pass its 12 minute limit. No approved requirement changes.

- SwRS-MDOKFSTUDIO-DELIV-035 (proposed): S5, `just ci-visual 2` also runs `test/page/plantUmlFileInChromium.test.ts`, with Chromium required, and part 1 no longer does.
- Verification: test/build/test_workflows.py and test/build/visualScope.test.ts.

### An element of a PlantUML diagram kept in a .puml file takes a comment: SwRS-MDOKFSTUDIO-REVIEW-087 to REVIEW-091, DIAG-036

Reason: CR-734. A `.puml` file took a comment on the whole diagram only. No approved requirement changes: StRS-MDOKFSTUDIO-REVIEW-002 already says "a Mermaid or PlantUML box-and-arrow diagram".

- SwRS-MDOKFSTUDIO-REVIEW-087 (proposed): the positions of a `.puml` file count from its first line, its byte order mark left out.
- SwRS-MDOKFSTUDIO-REVIEW-088 (proposed): S8 and S9 cover a `.puml` file; S9 and S10 say that nothing above the first line that begins with `@start` is read, in a file as in the document.
- SwRS-MDOKFSTUDIO-REVIEW-089 (proposed): S1, S5 and S6 cover a `.puml` file and the included files read next to it.
- SwRS-MDOKFSTUDIO-REVIEW-090 (proposed): S2 covers a diagram that is not available, not only one that fails to draw. An element thread on such a diagram had no badge.
- SwRS-MDOKFSTUDIO-REVIEW-091 (proposed): S1 and S6 cover a `.puml` file; the S4 row that offered nothing on one is removed.
- SwRS-MDOKFSTUDIO-DIAG-036 and StRS-MDOKFSTUDIO-DIAG-007 (proposed): a click on an element of a `.puml` file that takes a comment or has a thread goes to the element.
- SwRS-MDOKFSTUDIO-EMBED-011 (proposed): S1, the `refresh()` of the embedded Studio also draws again the PlantUML diagrams that include files. It left the old drawing (found while writing CR-734, also for a diagram written in the document).
- Verification: test/session/dependencyWatch.test.ts, test/host-web/webStudio.test.ts, test/page/plantUmlFileInChromium.test.ts, test/session/diagramFileComments.test.ts, test/core/comments/plantUmlSources.test.ts, test/page/plantUmlDrawnByHostInChromium.test.ts, test/walks/diagrams.test.ts and test/integration/acceptance/diagrams.acceptance.ts.

## 2026-12-30

### Documents with context tags or wikilinks render without an error: SwRS-MDOKFSTUDIO-MYST-005 S11, PREVIEW-004 S5

Reason: CR-750. Tests now guard two earlier fixes of the preview. No behaviour and no approved requirement changes.

- SwRS-MDOKFSTUDIO-MYST-005 (proposed): S11 is new.
- SwRS-MDOKFSTUDIO-PREVIEW-004 (proposed): S5 is new.
- Verification: test/core/render/contextTagDepth.test.ts and test/core/render/mystFeatures.test.ts.

### A sample block goes after the whole block that holds the caret: SwRS-MDOKFSTUDIO-EDIT-094 S3, TABLE-015 S4

Reason: CR-752. With the caret in a list, a quote, code, a math or HTML block, a definition list or a table, a sample block was written at the caret and cut the block in two. No approved requirement changes.

- SwRS-MDOKFSTUDIO-EDIT-094 (proposed): new S3, the caret inside a container; the detail lines, which listed the places where a sample stayed at the caret, state where it goes now.
- SwRS-MDOKFSTUDIO-TABLE-015 (proposed): S4 covers a table inside a list or a quote; the normative sentence and S5 say "block" where they said "paragraph".
- SwRS-MDOKFSTUDIO-EDIT-096, 097, 098, 104, 125, 126, 131, DIAG-005, TABLE-018 and StRS-MDOKFSTUDIO-TABLE-008 (proposed): after the block that holds the caret; the titles of EDIT-125 and 126 say so.
- SwRS-MDOKFSTUDIO-EDIT-094 (proposed): a detail line says that a `(label)=` target line stays with the block that follows it, past reference and footnote definitions, and within its list item, quote or directive; the sample was written at the caret there.
- SwRS-MDOKFSTUDIO-EDIT-094 (proposed): the same detail line says that a `(label)=` line written directly under a list, a quote, a table or a footnote definition ends it, so the sample goes before the label, which it took.
- A fence opened on the line of a definition marker is read as closing where the renderer closes it; the sample could be written far below, or inside a later code block.
- SwRS-MDOKFSTUDIO-TABLE-017 and TABLE-018 (proposed): a detail line says that converting or captioning the table of a list item keeps its indentation, so it stays in the item.
- Sources: src/page/modules/sampleBlocks.ts, src/page/modules/editActionHelpers.ts, src/page/modules/tableEditActions.ts.
- Verification: test/page/modules/sampleInsertion.test.ts and test/page/modules/slashMenu.test.ts.

### A double-click edits the text of a Mermaid box or arrow: SwRS-MDOKFSTUDIO-EDIT-142

Reason: CR-753. A label of a drawn diagram could only be changed by editing its source. No approved requirement changes; StRS-MDOKFSTUDIO-EDIT-009 gets the new requirement in its generated links only.

- SwRS-MDOKFSTUDIO-EDIT-142 (proposed, new), derived from StRS-MDOKFSTUDIO-EDIT-009: the field, where it opens, how the label is written, the threads that follow it and the refusals.
- SwRS-MDOKFSTUDIO-EDIT-009 (proposed): S1 lists the refusal of this edit while a block edit is open.
- SwRS-MDOKFSTUDIO-WORK-019 (proposed): S10 says what a double-click on a diagram label does; the criterion that the page registers no double-click listener, already untrue for inline threads and image targets, now says that a double-click reveals no line of its own.
- SwRS-MDOKFSTUDIO-REVIEW-091 (proposed): S2 and S4 say how the double-click and the open field meet the pick.
- SwRS-MDOKFSTUDIO-REVIEW-088 (proposed): S3 says that a label reworded in the drawing keeps its threads.
- Verification: test/core/comments/diagramTextEdit.test.ts, test/core/protocol/pageToHost.test.ts, test/session/diagramTextEdit.test.ts, test/page/diagramTextEditInChromium.test.ts, test/page/diagramTextInChromium.test.ts and test/integration/realInput/diagramTextEdit.ts.

## 2026-12-29

### A closing context tag under a line of text shows nothing: SwRS-MDOKFSTUDIO-MYST-005 S4 and S10

Reason: CR-736. A context tag written directly under a line of text is part of that paragraph and shows nothing, but its closing tag showed as literal text. No approved requirement changes.

- SwRS-MDOKFSTUDIO-MYST-005 (proposed): S10 is new, for the closing tag whose opening tag is a line of a paragraph above it in the same container; S4 points to it.
- Verification: test/core/render/mystScenarios.test.ts, test/core/render/linearScans.test.ts, test/core/render/contextTagDepth.test.ts and test/core/comments/inFilePlacement.test.ts.

### Harden the file-read check of PlantUML diagrams: SwRS-MDOKFSTUDIO-DIAG-048

Reason: CR-751. With an own JAR or command, a diagram whose file read the check cannot follow is refused, as the owner decided. No approved requirement changes.

- SwRS-MDOKFSTUDIO-DIAG-048 (proposed): new rows in S2 and S3 (a variable whose name the diagram builds, and a path that calls a function returning a written text, included), a verification note (what the cases of the file-read check show, and what they do not), and "Known limits" rewritten: a check of the diagram's text, not a sandbox and not a guarantee, with assembled text not covered.
- Verification: test/core/render/plantUmlFileReads.test.ts.

### Faster first preview in a large workspace: SwRS-MDOKFSTUDIO-WORK-004 verification notes updated

Reason: the first preview of a small Markdown file in a large workspace waited for costs that do not depend on the file. No normative behaviour and no scenario changes.

- SwRS-MDOKFSTUDIO-WORK-004 (proposed): the verification notes say that the render worker is the first thing the first preview starts, and that a render asked before it is ready waits for it; every render stays in the worker, the existing fallback aside.
- Also delivered: the highlighter is not loaded for inline code alone; the `conf.py` fallbacks are checked together; the first render skips the typing delay; the pending page is written once; the first render does not wait for the group lock; a theme change on a page without a diagram reads no style; the operating system user name is read once; files are read by Node, with `workspace.fs` for what Node cannot read.
- Verification: test/node-services/renderWorker.test.ts, test/host/workerStart.test.ts, test/host/firstRender.test.ts, test/build/bundleSplit.test.ts, test/core/render/highlight.test.ts, test/core/myst/confLocator.test.ts, test/host/openCompletes.test.ts, test/node-services/paths.test.ts and test/page/modules/diagramRuntime.test.ts.
- File reads: test/host-vscode/fileReads.test.ts and, in a real VS Code window, test/integration/fileReads.test.ts compare the host file port with what it must answer. No scenario describes that port, so these tests carry no marker, except the resource refusals over it (SwRS-MDOKFSTUDIO-TRUST-008 S3).

### A sample block goes after the paragraph, and the buttons before a rule leave its click zone free: SwRS-MDOKFSTUDIO-EDIT-134 S1, TABLE-015 S3

Reason: CR-746. A palette action that inserts a sample block split the paragraph that held the caret, and in front of a horizontal rule a move arrow or Delete block took the click that opens the rule. No approved requirement changes.

- StRS-MDOKFSTUDIO-TABLE-008 (proposed): the new table goes after the paragraph that holds the caret, where it said after the selection (description, normative behavior, constraints and path S1).
- SwRS-MDOKFSTUDIO-TABLE-015 (proposed): the normative sentence; S3 asserted that the paragraph is split and now says that it stays whole; S5 puts the table after the paragraph of the caret or the selection.
- SwRS-MDOKFSTUDIO-TABLE-017 S3, TABLE-018 (normative and S5) (proposed): after the paragraph, which stays whole.
- SwRS-MDOKFSTUDIO-EDIT-094 (proposed): the GIVEN of S1 is a caret anywhere in a paragraph; a detail line says where a sample goes and where it stays at the caret.
- SwRS-MDOKFSTUDIO-EDIT-096, 097, 098, 104, 125, 126, 131 and DIAG-005 (proposed): with nothing selected the block goes after the paragraph that holds the caret; the titles of EDIT-125 and 126 say so.
- SwRS-MDOKFSTUDIO-EDIT-134 (proposed): S1 covers the whole width of the column, its left edge included, where the buttons of the insert point sit.
- Sources: src/page/modules/editActionHelpers.ts, src/core/syntax/markdownSyntax.ts, src/core/syntax/blockQuoteRange.ts, src/page/features/blockMoves.ts, src/core/preview/styles/editModeStyles.ts.
- Verification: test/page/modules/sampleInsertion.test.ts, test/page/modules/slashMenu.test.ts, test/page/modules/editActions.test.ts and test/page/blockEditorInChromium.test.ts.

### The text marks of a Vega chart take the foreground of the page: SwRS-MDOKFSTUDIO-DIAG-022

Reason: CR-749. Full Vega reads only `fill` on a text mark, so its black default applied and the labels of a tree could not be read on a dark theme.

- SwRS-MDOKFSTUDIO-DIAG-022 (proposed), S1: the text marks of a Vega chart use the foreground of the page unless the specification sets their colour; "the marks use the link colour" now reads "the other marks".
- Verification: test/page/modules/vegaChart.test.ts and test/visual/capture_chart_theme.py.

### A test suite with a pattern that matches no file is refused: SwRS-MDOKFSTUDIO-DELIV-054; the contract step is removed: DELIV-024, DELIV-048

Reason: CR-747. `just contracts` had run no test since its only test file was deleted with the code it tested, and it passed.

- SwRS-MDOKFSTUDIO-DELIV-054 (new, proposed): the runner of the Node suites starts no test and exits 1 when a pattern matches no file, and names each such pattern and the suite.
- SwRS-MDOKFSTUDIO-DELIV-024 (proposed), S3 and S5: `contracts` is no longer a step of `just check`; S5 lists the seventeen steps.
- SwRS-MDOKFSTUDIO-DELIV-048 (proposed): the statement no longer names a contract suite.
- Verification: test/build/testSuitePatterns.test.ts and test/build/test_check_runner.py.

### Comments on an element of a PlantUML box-and-arrow diagram

Reason: CR-733. A comment could name an element of a Mermaid diagram only; on a PlantUML diagram a reader could comment the whole diagram alone.

- StRS-MDOKFSTUDIO-REVIEW-002 (approved): two texts change, as the owner approved them on 2026-12-27: the "Selections in diagrams" line of the constraints and the REVIEW-091 option of path S1, step 1, now name "a Mermaid or PlantUML box-and-arrow diagram". `approved_by` and `approved_at` are set again.
- SwRS-MDOKFSTUDIO-REVIEW-087 (proposed): line 1 of the positions in a PlantUML fence and directive (S5).
- SwRS-MDOKFSTUDIO-REVIEW-088 (proposed): new scenarios S9, the elements of a PlantUML sequence, class, state, component, use case and deployment diagram, and S10, what a source holds that is no element; a labelled arrow starts with a colon there too (S4).
- SwRS-MDOKFSTUDIO-REVIEW-089 (proposed): new scenarios S5, how an element is tied to one thing drawn, a JAR included, and S6, a box that an include and the diagram both write. S5 also says that what the drawing hides or removes is tied to nothing, and where the engine counts a participant first named by a note on several lines.
- SwRS-MDOKFSTUDIO-REVIEW-088 (proposed): S10 says that a frame without a name is no element and that a `hide`, `show` or `remove` of a stereotype leaves the rest of the diagram listed; S6 bounds the time of a PlantUML reading too.
- SwRS-MDOKFSTUDIO-REVIEW-090, 091, 092 (proposed): PlantUML diagrams written in the document; a `.puml` file and a drawing without element information offer nothing.
- Verification: test/core/comments/plantUmlSources.test.ts and plantUmlSourceCost.test.ts, test/session/plantUmlComments.test.ts, test/page/plantUmlTiesInChromium.test.ts, plantUmlPickInChromium.test.ts and plantUmlDrawnByHostInChromium.test.ts.

### Comments on an element of a Mermaid diagram kept in a file

Reason: CR-732. A comment could name an element of a diagram written in the document only; a diagram kept in a `.mmd` file offered nothing, and did not count in the rank of the diagrams of a thread.

- SwRS-MDOKFSTUDIO-REVIEW-087 (proposed): a diagram file counts in the rank, also one that cannot be read (it did not count), an empty directive and included content do not (S4); line 1 of the positions in a file (S5).
- SwRS-MDOKFSTUDIO-REVIEW-088 (proposed): new scenario S8, a diagram kept in a file.
- SwRS-MDOKFSTUDIO-REVIEW-091 (proposed): the source may be a file (S1, S2, S3, S6, S7); "a diagram file" leaves the cases where nothing is offered and "a diagram file that cannot be read" joins them (S4).
- SwRS-MDOKFSTUDIO-REVIEW-015, 047, 084, 089, 090, 092 (proposed): the same rules where the source of a diagram is a file.
- SwRS-MDOKFSTUDIO-DIAG-036 (proposed): a plain click in reading mode on an element that takes a comment or has a thread no longer opens the file (normative sentence, S1, new scenario S3).
- StRS-MDOKFSTUDIO-DIAG-007 (proposed): path S3 step 1 and the use case diagram show that case.
- StRS-MDOKFSTUDIO-REVIEW-002 (approved): no authored text change.
- Verification: test/session/diagramFileComments.test.ts, test/session/commentWorkerHosts.test.ts and test/page/diagramPickInChromium.test.ts.

### A name that starts with two dots is below the folder that holds it: SwRS-MDOKFSTUDIO-TRUST-008 S1, TRUST-002 S3 and S4, PREVIEW-057 S1, FM-013 S1, FM-014 S5, MYST-016 S2, WORK-011 S3

Reason: CR-748. Seven containment checks took a relative path that starts with two dots, such as `..drafts/note.md`, as leaving its root. Only `..` itself, `..` followed by the separator, or another drive leaves it now. A preview with restricted reads keeps refusing such a name, as a hidden path. No statement changes; no use case changes.

- SwRS (all proposed): each of the seven gains a row or a triple for such a name, and its verification notes name the new test.
- Sources: src/core/path/isWithin.ts, the one containment test, used by the seven checks, isPathWithin and isInsideFolder.
- Verification: test/security/resource-policy.test.ts, test/security/readOnlyRoot.requirements.test.ts, test/session/previewNavigator.test.ts, test/core/frontmatter/fileLinks.test.ts, test/core/frontmatter/stemIndex.test.ts, test/core/myst/confLocator.test.ts and test/host/lifeReq.requirements.test.ts.

### Two documents no longer stall or crash the preview: SwRS-MDOKFSTUDIO-MYST-029 S3, TRUST-009 S7, PREVIEW-011 S6

Reason: CR-744. Two documents (cases 1 and 2), and a third one of the same family as case 2 (case 3), held the preview or made it fail. No approved requirement changes.

- SwRS-MDOKFSTUDIO-MYST-029 (proposed): new scenario S3, the fences left open are read in a loop, with work that grows with the document.
- SwRS-MDOKFSTUDIO-TRUST-009 (proposed): one row of S7 for a tree deeper than the renderer keeps.
- SwRS-MDOKFSTUDIO-PREVIEW-011 (proposed): the depth of the parsed tree is bounded by a new source patch, of myst-parser 1.8.1; new scenario S6.
- A fourth crash found on the way (case 4) is fixed with a test linked to SwRS-MDOKFSTUDIO-PREVIEW-004; the behaviour it states does not change.
- One difference from the previous render: when a block break already stands before the open fences, a block break written after several of them is now shown as text, as SwRS-MDOKFSTUDIO-MYST-030 states.
- The reading of the fences left open has fixed limits, on the lines read again, on how deep they are read again and on the lines read whole for definitions and directive options: past the first two, a fence stays as the parser reads it; past the third, a reference to a definition written inside a later open directive may stay as written, and a later directive with options may be read differently (SwRS-MDOKFSTUDIO-MYST-029 S3).
- Sources: src/core/render/mystUnclosedFences.ts, src/core/render/mystOpenRegion.ts, src/core/render/mystInlineTransforms.ts, scripts/myst-patches.mjs.
- Verification: test/core/render/mystUnclosedFences.test.ts, test/core/render/mystTreeBound.test.ts, test/build/mystSourcePatches.test.ts and test/core/render/renderReq.coreRows.requirements.test.ts.

### Comments on an element of Mermaid sequence, class, state and ER diagrams

Reason: CR-731. A comment could name an element of a Mermaid flowchart only; a reader of the four other box-and-arrow types had nothing to click.

- StRS-MDOKFSTUDIO-REVIEW-002 (approved): two texts change, as the owner approved them: the "Selections in diagrams" line of the constraints and the REVIEW-091 option of path S1, step 1, now say "a group of a Mermaid box-and-arrow diagram" for "a subgraph of a Mermaid flowchart". `approved_by` and `approved_at` are set again.
- SwRS-MDOKFSTUDIO-REVIEW-088 (proposed): the types whose elements are listed and what is an element in each (S7), the label test by type (S4), a type whose elements are not listed (S5) and the limit of 500 arrows for every type (S6).
- SwRS-MDOKFSTUDIO-REVIEW-089, 090, 091, 092 (proposed): the four new types; a sequence participant drawn twice is one element.
- SwRS-MDOKFSTUDIO-REVIEW-010, 012, 014, 015, 027, 062, 064, 076, 084, 085 (proposed): "flowchart" reads "diagram" where the rule now holds for every listed type.
- Verification: test/core/comments/elementSources.test.ts and elementSourcesCost.test.ts, test/page/diagramTypesInChromium.test.ts, test/session/diagramCreate.test.ts and test/integration/realInput/diagramPick.ts.

### Every use case path and behaviour scenario has a test, and the requirements lint keeps it so: SwRS-MDOKFSTUDIO-DELIV-053, DELIV-036, DELIV-001 S5

Reason: CR-715. The coverage mode of requirements/config.yml is now `linked-swrs-and-acceptance-paths`, and `just requirements-lint` refuses a use case path with no test or no acceptance and a behaviour scenario with no test. No use case is waived. No statement, description or scenario of a StRS changes: the 108 use cases gain the generated fields `tested_in_files` and `accepted_in_files`, and the approvals keep their `approved_by` and `approved_at`.

Figures of the home of the requirements site before and after the switch: use case paths tested 184/184 and 184/184; paths accepted 184/184 and 184/184; use cases covered 104/108 and 108/108; behaviour scenarios tested 3366/3366 and 3374/3374, the eight new ones included. The check counts 3366 tested scenarios, those of the behaviours that are not exempt.

- SwRS-MDOKFSTUDIO-DELIV-053 (proposed, new): the requirements lint refuses a path or a scenario with no test.
- SwRS-MDOKFSTUDIO-DELIV-036 (proposed): the acceptance waiver is in place of both the tested and the accepted files of a waived path; the statement, the description, S2 and the verification notes.
- SwRS-MDOKFSTUDIO-DELIV-001 (proposed): the GIVEN of S5 names the coverage mode of its figures.
- Sources: scripts/check_scenario_coverage.py, justfile, test/site/requirementsSite/frame.ts.
- Verification: test/build/test_check_scenario_coverage.py, test/site/requirementsSite/frame.test.ts, test/site/requirementsSite/okfreqChunks.test.ts and test/site/requirementsSite/chunks.test.ts.

### A right-to-left list item has its bullet on the right: SwRS-MDOKFSTUDIO-GFM-003 S2 and S4, SwRS-MDOKFSTUDIO-GFM-001 S3

Reason: CR-737. An Arabic or Hebrew list item kept its bullet or number on the left, because the item never became right-to-left and the indent of a list was on the left only. No approved requirement changes.

- SwRS-MDOKFSTUDIO-GFM-003 (proposed): the normative sentence says that a list item leaves room for its bullet where its text starts; S2 says that the first paragraph or heading of an item takes the direction of the item; S4 is new, for the bullet, number and box of a right-to-left item.
- SwRS-MDOKFSTUDIO-GFM-001 (proposed): S3 puts the 2em indent on the side where an item starts.
- SwRS-MDOKFSTUDIO-GFM-003 S5 (new): the code, tables and other blocks of a right-to-left item stay left-to-right; inline code, formulas and code blocks read left to right in any right-to-left text. S2 limits "a div gets no dir" to a div outside a list item.
- Verification: test/page/listDirectionInChromium.test.ts and test/security/html-policy.test.ts.

### A code cell shows no +++ paragraph: SwRS-MDOKFSTUDIO-MYST-030 S1

Reason: CR-735. The preview showed a `+++` paragraph above the code of every `{code-cell}`, which the parser returns as a `block`, the node type of a `+++` line. No approved requirement changes.

- SwRS-MDOKFSTUDIO-MYST-030 (proposed): S1 gains a row for a `{code-cell}`, which shows its code and its output note with no `+++` paragraph, and the verification notes follow. The normative sentence is unchanged.
- Verification: test/core/render/blockBreakInContainer.test.ts and test/core/render/mystScenarios.test.ts.

### After a keystroke, the file search and the tag check read only the changed chunk: SwRS-MDOKFSTUDIO-WORK-015 S21 new

Reason: CR-726. After a keystroke in a document rendered by chunks, the whole HTML was sent a second time by the renderer and read again for the files it asks for and for document-level tags. No approved requirement changes.

- SwRS-MDOKFSTUDIO-WORK-015 (proposed): S21 new, with its memory rule and verification notes.
- SwRS-MDOKFSTUDIO-TRUST-022 (proposed): S2 gains the file added or removed under an unchanged chunk; the criteria say what is kept by chunk.
- Two product bugs found while verifying, fixed: the content patch kept the old block when a file was added or removed under an unchanged chunk (WORK-015 S11, a row added), and a page built from chunks reported a refusal twice (TRUST-022 S2, a row added).
- Verification: test/session/webview.keystrokeCost.test.ts, test/session/webview.chunkedContent.test.ts, test/session/baselineDiff.test.ts, test/node-services/renderWorker.test.ts and test/host-memory/browserRenderWorker.test.ts.

### The unit tests load no stale web host: SwRS-MDOKFSTUDIO-DELIV-024 S8 added

Reason: CR-738. After a rebase, `just check` ran new tests against a web host built from older sources, so it could fail or pass wrongly. No behaviour of the product changes, and no approved requirement changes.

- SwRS-MDOKFSTUDIO-DELIV-024 (proposed): new scenario S8, `just unit` rebuilds a web host that was built earlier before the first unit test, and a failed build fails it with no test run.
- Verification: test/build/test_check_runner.py.

### A refused file drop says why on screen: SwRS-MDOKFSTUDIO-EDIT-075 S5

Reason: CR-743. When the host refused a drop, the reason went only to the status element that screen readers read, so a sighted writer saw nothing. The requirement stays proposed; StRS-MDOKFSTUDIO-EDIT-016 is unchanged.

- SwRS-MDOKFSTUDIO-EDIT-075 (proposed): new scenario S5 (the notice by the insertion bar, its text, its 6 seconds, the window edge when the bar is out of view, announced once); the refusal rows of S3 cite it; the verification notes follow.
- S5 also says that an answer arriving after the page took a newer render is discarded and shows nothing, that a render which builds the bar again keeps the notice, and that the notice shows at the bar of the drop it answers.
- The host answers a drop as a drop (`op: "drop"`) instead of a paste, so the page can tell the two apart, and repeats the page's number of the drop (`dropId`).
- Verification: test/page/runtimeFileDrop.test.ts, test/session/dropFiles.requirements.test.ts and test/page/dropNoticeInChromium.test.ts; test/integration/dropFiles.test.ts runs in CI.

## 2026-12-28

### Plugin installs serve the last release, and the JAR check sees more of the forms that read a file: SwRS-MDOKFSTUDIO-DELIV-003 and DELIV-004, SwRS-MDOKFSTUDIO-DIAG-048 S2

Reason: CR-724. Claude Code and Codex installed the plugin from the latest commit of `main`, and the check before the PlantUML JAR missed `!includeurl`, directives with no space, image tags with a space or `src=`, and `sprite` paths. No approved requirement changes.

- SwRS-MDOKFSTUDIO-DELIV-003 (proposed): the three catalogs name a tag; the Claude Code and Codex ones name the release tag of the package version.
- SwRS-MDOKFSTUDIO-DELIV-004 (proposed): the version commit sets that tag in the two catalogs, and the repository check fails when it differs.
- SwRS-MDOKFSTUDIO-DIAG-048 (proposed): S2 gains rows for the new forms; only the URLs PlantUML loads are passed through, any other `scheme:` name is checked as a path, an `<img` inside a tag is checked, and an image path is read with the characters `~` hides. The `~/` row says that every include but `!import` starting with `~/` is refused, whatever the workspace holds; a `::` name is checked from the workspace folder. The notes state the limit: deeper preprocessor forms are not covered. The forms come from the PlantUML source, and a run of its JAR outside the tests, which run no JAR, showed which of them it reads. With the PlantUML 1.2026.8 JAR, `!includeurl`, the unquoted includes with no space, the image forms and `sprite` are read; the quoted includes with no space and `!import` were not seen to read a file and are refused as a precaution.
- Verification: test/build/test_plugin_manifests.py, test/build/test_release.py and test/core/render/plantUmlJarIncludes.test.ts.

### Placing the blank-line blocks does not search every block for each run: SwRS-MDOKFSTUDIO-EDIT-049 S9

Reason: CR-730. On a large document with many runs of blank lines, turning edit mode on, or editing next to a run, froze the preview for seconds: the page went through every top-level block for each run. Where the blocks go does not change. No approved requirement changes.

- SwRS-MDOKFSTUDIO-EDIT-049 (proposed): new boundary scenario S9 and its verification notes.
- Sources: src/page/features/blankRunHosts.ts, src/page/features/blankLines.ts.
- Verification: test/page/runtimeBlankLinesContainers.test.ts and test/page/blankRunSearch.test.ts.

### Editing scenarios: a test for each unmarked one, some rows corrected, eight product bugs fixed

Reason: CR-709. 206 scenarios of the editing scope had no test that named them. Each one now has a marked test, existing, completed or new, and markers that named another scenario are moved. Each scenario was then read against its tests row by row and outcome by outcome, and the missing assertions were added. No requirement or scenario is added or removed. Where a test found a product bug, the product is fixed; where a row contradicted the product or another row, the row is corrected. All these requirements stay proposed.

Product fixes:

- SwRS-MDOKFSTUDIO-EDIT-024: the move shortcut pressed in a table cell editor was passed on to VS Code; it is now consumed and moves nothing.
- SwRS-MDOKFSTUDIO-EDIT-027: a block move the host never answered left its insert bar marked as pending; the mark is cleared with the request.
- SwRS-MDOKFSTUDIO-EDIT-038: keyboard navigation entered an included block held by an admonition or another container; it passes over it, as at the top level.
- SwRS-MDOKFSTUDIO-EDIT-047: a GitHub alert in a document with lone CR line endings was not rendered as an alert.
- SwRS-MDOKFSTUDIO-EDIT-049: blank lines inside a code or math directive outside a box were shown as blank-line blocks.
- SwRS-MDOKFSTUDIO-EDIT-055: a copy of a selection inside the current side of a side-by-side card held the shown text, and one that started or ended there, or ended right after its block, could leave that block out of the Markdown; it now copies the Markdown, as for any block. No row changes; the verification notes follow.
- SwRS-MDOKFSTUDIO-EDIT-113: rich text pasted as Markdown lost blank lines inside its code blocks.
- SwRS-MDOKFSTUDIO-EDIT-129: Inline code beside a lone backtick wrote a broken run of backticks; it now makes no edit.

Corrected rows and statements:

- SwRS-MDOKFSTUDIO-EDIT-009: the request is ignored for a plus insert point or a click made before the first source arrived; a click or Enter on another block saves and opens it (S6). The checkbox row is now tested.
- SwRS-MDOKFSTUDIO-EDIT-014 S7: Cmd or Ctrl with Enter is Done, not a key left to the text box.
- SwRS-MDOKFSTUDIO-EDIT-015 S7: Enter also continues a list with its indentation and marker.
- SwRS-MDOKFSTUDIO-EDIT-031: a previewReady keeps the lock of a detached edit, whatever it reports.
- SwRS-MDOKFSTUDIO-EDIT-034 S2: a save or cancel that names another document is dropped without an answer, and a cancel does not compare the original text.
- SwRS-MDOKFSTUDIO-EDIT-049 S4 and S6: a run inside a container shows its blocks in the container; the cases that show nothing are the ones listed.
- SwRS-MDOKFSTUDIO-EDIT-067: the scenario names the heading it copies from, both edges before its end.
- SwRS-MDOKFSTUDIO-EDIT-071: the cap also covers the field name of a front matter key or value editor.
- SwRS-MDOKFSTUDIO-EDIT-072: the button lists of the four modes are those of the palette (Table of contents, Option, Card, Grid, Content tabs, PlantUML diagram).
- SwRS-MDOKFSTUDIO-EDIT-073: the tooltip slides in over 120 ms.
- SwRS-MDOKFSTUDIO-EDIT-084 S3 and S7: the refused colour of the rows is `redd`; `red` is a named colour that is kept.
- SwRS-MDOKFSTUDIO-EDIT-094 S1: the caret is at the end of the paragraph.
- SwRS-MDOKFSTUDIO-EDIT-096 S5: the three version types of the `/` menu are accepted too.
- SwRS-MDOKFSTUDIO-EDIT-104 S8: a path picked after the form closed is ignored; a late refusal still shows its reason.
- SwRS-MDOKFSTUDIO-EDIT-110 S7: the base64 data has a length that is a multiple of four, with its padding.
- SwRS-MDOKFSTUDIO-EDIT-113 S8 and S9: only the opening angle bracket is escaped; the blank lines inside a code block are kept.
- SwRS-MDOKFSTUDIO-EDIT-116 S2 and S5: the order of the slash menu headings starts with Blocks, then Text; for the query key, Key ranks first.
- SwRS-MDOKFSTUDIO-EDIT-118 S8: the slash chord of the row is the Comment shortcut; there is no Alert shortcut.
- SwRS-MDOKFSTUDIO-EDIT-121 S3 and S4: the alias of Collapsible is `/collapse`, and the table cell row is the Strict mode one.
- SwRS-MDOKFSTUDIO-EDIT-129 S8 and S10: the whole marker run row has a test; Inline code with the caret in a word wraps the word and selects it.
- SwRS-MDOKFSTUDIO-EDIT-137 S1 and S2: the Edit figure button is hidden while the editor of its figure is open; after a scroll it follows the hovered figure and stays shown.
- Verification notes of the editing SwRS follow the tests; the 14 that named test/integration/realInput/markers.ts, a file that no longer exists, name the file that holds the test.

### Six smaller costs of the renderer and the host are removed: scenarios of seven SwRS

Reason: CR-729. Dollar amounts and footnotes are read in linear time, the Auto width mode groups its measures, the Git user name is kept until something can change it, the render thread stays while a preview is visible, and very deep nesting renders instead of failing. No page changes, except above the depth the sanitizer already cuts; a new comment of a user whose name is in the global Git configuration only now carries it. No approved requirement changes.

- New scenarios: SwRS-MDOKFSTUDIO-MYST-025 S3, PREVIEW-011 S5, PREVIEW-022 S11, REVIEW-016 S7 and S8, EDIT-049 S10 and WORK-004 S5; SwRS-MDOKFSTUDIO-TRUST-009 S7 gains the Markdown inputs.
- Changed: the normative paragraphs of MYST-025, PREVIEW-011, REVIEW-016 (the name of the global Git configuration follows the repository's, on the owner's answer) and WORK-004 name the new behaviour; REVIEW-016 S5 follows; the verification note of WORK-004 on the idle stop follows.
- Sources: `src/core/render/`, `scripts/myst-patches.mjs`, `src/page/modules/`, `src/host-vscode/headBaseline.ts`, `src/node-services/renderWorker.ts`, `src/session/previewManager.ts`. Tests: the files the verification notes name.

### The Main paths check refuses a path with no steps: StRS-MDOKFSTUDIO-WORK-009 S1 written as steps

Reason: CR-727. A use case could declare a path and give it no steps, and the lint passed. No behaviour of the product changes, and no approved requirement changes.

- StRS-MDOKFSTUDIO-WORK-009 (proposed): the paragraph of path S1 "Open Studio at a line" is replaced by three states whose steps cite SwRS-MDOKFSTUDIO-WORK-049 and WORK-047; the owner agreed on 2026-12-27. Its id, title and test markers are unchanged.
- Changed: `requirements/guidelines/project.guidelines.md` ("Main paths of a StRS"): every path declared in `scenarios:` has a numbered state and a step.
- Sources: `scripts/check_main_paths.py`. Tests: `test/build/test_check_main_paths.py`.

### A Replace all that changes nothing makes the first match current: SwRS-MDOKFSTUDIO-PREVIEW-042 S9

Reason: CR-723. S9 says the first match left is current after Replace all, but a Replace all that left the text as it was kept the current match; the owner confirmed the requirement (2026-12-27). No approved requirement changes.

- SwRS-MDOKFSTUDIO-PREVIEW-042 (proposed): the Replace all row of S9 says that it includes a Replace all that changes nothing, where the first match is current as soon as the answer comes and that answer opens no folded section; the verification notes follow.
- Verification: test/page/modules/findBar.test.ts and test/page/ownScroll.test.ts.

### Wiki links and the find bar stop repeating a whole search: SwRS-MDOKFSTUDIO-PREVIEW-042 S10 new, SwRS-MDOKFSTUDIO-PREVIEW-058 S7

Reason: CR-725. Each link check searched the workspace again for every wiki link, and each character typed in the find bar read the whole page again. No approved requirement changes.

- SwRS-MDOKFSTUDIO-PREVIEW-042 (proposed): S10 new, what a search reads again, and Next and Previous after the text of the page changed.
- SwRS-MDOKFSTUDIO-PREVIEW-058 (proposed): the second row of S7 ("a request after the search ended: a new search runs") is now true of a click only; the other rows say when a link check uses a kept result and when it is dropped.
- SwRS-MDOKFSTUDIO-PREVIEW-054 (proposed): a known issue, a tooltip can follow a kept search that is out of date.
- Verification: test/session/wikiSearchKept.requirements.test.ts, test/page/findBarReadsInChromium.test.ts and test/host-web/findReplaceInChromium.test.ts.

### Comment work leaves the host thread: SwRS-MDOKFSTUDIO-WORK-004 S4 new

Reason: CR-728. On a long document holding many threads, listing them and creating one parsed the whole document on the extension host thread. No approved requirement changes.

- SwRS-MDOKFSTUDIO-WORK-004 (proposed): the statement and title cover the comment work beside the render; S4 new, with its verification notes.
- SwRS-MDOKFSTUDIO-REVIEW-015, REVIEW-064, REVIEW-069, REVIEW-075, REVIEW-083, REVIEW-084, REVIEW-085 and REVIEW-092: the markers follow the planners from src/session/features/ to src/core/comments/; behaviour unchanged.
- SwRS-MDOKFSTUDIO-REVIEW-015 S5: the check that a passage is the only one of its text scanned the whole document once per line; it scans it once, with a test that counts the scans.
- Verification: test/session/commentHostThread.test.ts, test/session/commentWorkerHosts.test.ts, test/node-services/renderWorker.test.ts, test/host-memory/endpointRenderer.test.ts, test/host-web/webWorker.test.ts and test/core/comments/inFilePlacement.test.ts.

### A move made between the new content and a late Replace answer is kept: SwRS-MDOKFSTUDIO-PREVIEW-042 S9

Reason: CR-721. When the host's answer to Replace came after the new content, a match reached in between was left for the one before it. No approved requirement changes.

- SwRS-MDOKFSTUDIO-PREVIEW-042 (proposed): S9 gains a row for a move made after the new content and before the answer, and the verification notes follow.
- SwRS-MDOKFSTUDIO-PREVIEW-043 (proposed): in S7, the accepted answer of such a replacement asks the dry run that fell due while it was in flight; a refused or timed-out answer does not.
- Verification: test/page/modules/findBar.test.ts and test/page/ownScroll.test.ts.

### Files dropped on the preview stay inside the workspace: SwRS-MDOKFSTUDIO-EDIT-075 S3

Reason: CR-722. A drop message with a disguised path could make the extension read a Markdown file outside the workspace; this needs a script already running in the preview page, and no way for a document to get one there was found. The requirement stays proposed; StRS-MDOKFSTUDIO-EDIT-016 is unchanged.

- SwRS-MDOKFSTUDIO-EDIT-075 (proposed): the S3 row on a file outside every workspace folder also names a path that leads outside by `..` or by a symbolic link, and a network address. A file behind a link that leaves the workspace was accepted before and is now refused.
- Verification: test/core/mapping/dropReferences.test.ts, test/session/dropFiles.requirements.test.ts, test/host-web/webHost.test.ts and test/integration/dropFiles.test.ts.

### Use case walks of the embed area, tested and accepted: SwRS-MDOKFSTUDIO-EDIT-003 S3 new, SwRS-MDOKFSTUDIO-EMBED markers corrected

Reason: CR-713. The four paths of the embed use case had an "Accepted by" and no "Tested by", and their walks left steps unproven. The walks found one defect, fixed here: in a Studio embedded in a web application, the undo, redo, select all and delete line keys did nothing in a block or table-cell text box. No approved requirement changes.

- StRS-MDOKFSTUDIO-EMBED-001: the four walks of test/host-web/studioInChromium.test.ts now test its paths as well as accept them; they and scenarios 4, 5, 7 and 11 of test/embed/editing.test.ts walk every step by real clicks and keys.
- SwRS-MDOKFSTUDIO-EDIT-003 (proposed): the statement covers the default keys in an embedded Studio, which has no VS Code to send the command back; S3 new.
- SwRS-MDOKFSTUDIO-EDIT-015 (proposed): the select-all row says who selects inside a web application.
- SwRS-MDOKFSTUDIO-EMBED: markers that named another scenario are moved or removed (EMBED-001, 020, 021, 022) and EMBED-011#S4 is marked on the test of an unknown theme.
- Verification: test/host-web/studioInChromium.test.ts, test/embed/editing.test.ts and test/page/hostHandBack.test.ts.

### Use case walks of the markdown-extensions area: StRS-MDOKFSTUDIO-MDEXT-001 Main paths, SwRS-MDOKFSTUDIO-MDEXT scenarios marked

Reason: CR-714. The use cases of the markdown-extensions area had no walk of their paths, StRS-MDOKFSTUDIO-MDEXT-001 had no path, and markers named another scenario. No behaviour of the product changes.

- Approved requirement changed: StRS-MDOKFSTUDIO-MDEXT-001. The owner agreed on 2026-12-26 (question walks-markdown-extensions-Q1), recorded in the change specification: path S1 "Legacy bold alert markers and coloured spans" written under Main paths, which was empty. `approved_by` unchanged, `approved_at` now `2026-12-28T05:21:43+01:00`, `verified` regenerated.
- StRS-MDOKFSTUDIO-MDEXT-001 S1: walked in test/walks/markdown-extensions.test.ts and accepted in real VS Code by test/integration/acceptance/gfm.acceptance.ts. StRS-MDOKFSTUDIO-MDEXT-002 S1 is walked in the same walk file, and accepted by test/integration/radioChoice.test.ts as before.
- SwRS-MDOKFSTUDIO-MDEXT-001 to MDEXT-006: the scenarios that no test marked now have one, and markers that named another scenario are moved or removed. Verification notes of MDEXT-002 to MDEXT-006 (proposed) corrected.

### Use case walks of the frontmatter area, tested and accepted; SwRS-MDOKFSTUDIO-FM-003 S2, FM-006 S6 and FM-034 S9 corrected to the product

Reason: CR-712. The use cases of the frontmatter area had no walk of their paths, or a walk on part of the product, and 63 scenarios had no test. No statement of a requirement and no StRS text changes; three defects found by a walk are fixed here.

- SwRS-MDOKFSTUDIO-FM-003 S2 and FM-006 S6 (proposed): Restricted Mode looks up no schema and shows the generic table, but does not lock the fields; "no field is editable" is removed (owner decision, 2026-12-26).
- SwRS-MDOKFSTUDIO-FM-034 S9 (proposed): a navigation waits at most 1 second for a pending save, below the host's own wait of 1.5 seconds, not 1.5 seconds.
- SwRS-MDOKFSTUDIO-WORK-015 S11 (text unchanged): after the properties table was replaced in place, the next change of the document loaded the whole page again; it is now patched.
- SwRS-MDOKFSTUDIO-FM-016 S7 and S8 (proposed): a link that has the keyboard keeps the focus when the properties table is updated, with its tooltip unless that had been closed, and the scroll that brings a focused link into view moves the tooltip instead of closing it. Two rows are added to S7 and the scroll row of S8 names the exception.
- StRS-MDOKFSTUDIO-FM-001 to 007: walks test and accept their paths.
- SwRS-MDOKFSTUDIO-FM-003, 006, 007, 010, 011, 015 and 028: the verification notes name the tests that exist.
- Markers that named another scenario are moved or removed (FM-003, 004, 006, 007, 012, 013, 015, 016, 018, 024, 029 and 037).
- Verification: test/walks/frontmatter.test.ts, test/integration/acceptance/frontmatter-schema.acceptance.ts and the tests of each scenario.

### Two scenario rows of the MyST area corrected to the product: SwRS-MDOKFSTUDIO-MYST-002 S2 and MYST-003 S2

Reason: CR-710. Two rows said what the preview does not do; the owner decided to keep the behaviour and correct the requirement (2026-12-27). No statement and no rendering changes.

- SwRS-MDOKFSTUDIO-MYST-002 S2 (proposed): `:emphasize-lines:` lists the displayed line numbers, so with `:lineno-start: 10` the second line is 11, not 2.
- SwRS-MDOKFSTUDIO-MYST-003 S2 (proposed): only an `{admonition}` of no named kind is titled Admonition; a directive name that is not registered makes no panel, it is shown as unresolved with its warning. The criteria and the verification notes follow.
- Verification: test/core/render/mystScenarios.test.ts, which now marks SwRS-MDOKFSTUDIO-MYST-003 S2.

### Mermaid 13: SwRS-MDOKFSTUDIO-DIAG-001 S7 new, DIAG-035 S3 changed, markup of Mermaid 12 removed

Reason: CR-717. Studio moves to Mermaid 13, which draws labels as SVG text, has no diagram style sheet, measures on a canvas and needs a registered layout engine and plugins. All rows below stay proposed; no approved requirement changes.

- SwRS-MDOKFSTUDIO-DIAG-001 (proposed): S4 states the SVG text labels and the pinned font in the configuration, with no measure element; S7 new, ELK as the default layout of the types that used it (agentflow and use case included), a swimlane's lanes, the hand-drawn look and `$$` labels.
- SwRS-MDOKFSTUDIO-DIAG-002 (proposed): author styles win with no style sheet of Studio in the picture, the labels of an author's treemap leaf keep their colour, S8 asks for readable attribute rows of an entity (a dark theme left every other one unreadable) and, in forced colours of either scheme, for the picture drawn without them on the preview theme's background (the edge label colour of S1 is then --studio-editor-background), known issue added on forced colours.
- SwRS-MDOKFSTUDIO-DIAG-003 (proposed): the drawing key holds the layouts and no style sheet.
- SwRS-MDOKFSTUDIO-DIAG-035 (proposed): S3 changed, a Mermaid text over its 50,000 characters now shows the error box with Mermaid's limit, because Mermaid refuses to draw it.
- SwRS-MDOKFSTUDIO-DIAG-045 (proposed): no measure element; the known issue on ELK ignoring the spacings is closed, ELK of Mermaid 13 reads them. S3 and S4 new: a sequence diagram keeps the text sizes of Mermaid 12 and every text fits its box (formatted notes, formulas and notes in a font of the author's included, at every note alignment), and a relationship label of an entity diagram, hand-drawn or not, stays at 14px; known issues on their shown sizes and on the wrapped frame titles.
- SwRS-MDOKFSTUDIO-DIAG-002 (proposed): S9 to S11 new, for what Mermaid 13 draws differently: Gantt task labels read on their bars, no rule under a mindmap node, an optional circle filled as the entities.

### HTML comments hidden by a list of prefixes: SwRS-MDOKFSTUDIO-REVIEW-024, EMBED-009 and EMBED-011

Reason: CR-720 (GitHub issue 828). Other tools write technical markers as HTML comments, and each showed a gray chip. The three requirements stay proposed; StRS-MDOKFSTUDIO-REVIEW-004 is unchanged.

- SwRS-MDOKFSTUDIO-REVIEW-024 (proposed): the statement excepts listed comments, those of the new setting markdownOkfSchemaStudio.preview.hiddenComments; S10 to S16 new.
- SwRS-MDOKFSTUDIO-EMBED-009 (proposed): S5 new, the option hiddenComments of createStudio; S4 also names a list that is not valid.
- SwRS-MDOKFSTUDIO-EMBED-011 (proposed): retitled, statement widened to the list of hidden comments, S5 new, setHiddenComments; S4 also covers a value that is not valid.
- Verification: test/core/render/hiddenComments.test.ts, test/session/hiddenComments.test.ts and test/host-web/hiddenComments.test.ts.

### Use case walks of the gfm area: SwRS-MDOKFSTUDIO-GFM scenarios marked, rows and verification notes corrected

Reason: CR-711. The five paths of the gfm use cases had no walk, scenarios had no test, and markers named another scenario. No behaviour of the product changes, and no approved requirement changes.

- StRS-MDOKFSTUDIO-GFM-001 and GFM-003: test/walks/gfm.test.ts walks their four paths, and test/integration/acceptance/code-blocks.acceptance.ts and gfm.acceptance.ts accept them in real VS Code. StRS-MDOKFSTUDIO-GFM-002 S1 is walked and accepted by the completed trust walks.
- SwRS-MDOKFSTUDIO-GFM-009 (proposed): S3 and S4 state the panel the product draws, a 1 px border and 4 px corners with the dark code background and none without it; S5 states the system colours the product uses, Highlight for additions and Mark for deletions.
- SwRS-MDOKFSTUDIO-GFM-013 (proposed): the title of S4 in the frontmatter takes the text of its heading.
- SwRS-MDOKFSTUDIO-GFM-001, GFM-002, GFM-015 and GFM-017 (proposed): verification notes corrected.
- SwRS-MDOKFSTUDIO-GFM: the scenarios that no test marked now have one, and markers that named another scenario are moved or removed.

### Review rows that contradicted the product: SwRS-MDOKFSTUDIO-REVIEW-009 S8, 013 S9 and 041 corrected

Reason: CR-707. The behaviour is kept and the rows now describe it. No product change.

- SwRS-MDOKFSTUDIO-REVIEW-009 (proposed): S8, a resolved orphaned comments entry is marked with the words ", resolved" and its attribute, and has no style of its own.
- SwRS-MDOKFSTUDIO-REVIEW-013 (proposed): S9, the row of the invalid anchor is removed (such a message is dropped with no answer, SwRS-MDOKFSTUDIO-REVIEW-015 S10); a body of no character or over 10 000 is dropped by the protocol with no answer, only a blank one is answered; title and marked tests follow.
- SwRS-MDOKFSTUDIO-REVIEW-041 (proposed): normative statement and S3, in edit mode the removed-lines marker stays visible but inert; there is none with Diff off or for malformed data.

### Use case walks of the preview area, tested and accepted: two corrected texts, SwRS-MDOKFSTUDIO-PREVIEW scenarios marked

Reason: CR-708. The use cases of the preview area had no walk of their paths, or a walk on part of the product. Two texts of the use cases and two SwRS scenarios promised what the preview does not do.

- StRS-MDOKFSTUDIO-PREVIEW-003: path S1, its diagram and the line under it said that the last good page stays with the diagnostics listed. When a later render fails the preview marks the page as stale and shows the reason; it lists diagnostics for a render that succeeds with diagnostics.
- SwRS-MDOKFSTUDIO-PREVIEW-008 (proposed): the title, the description and the normative statement are corrected the same way: diagnostics are listed, or, on a failure, the reason is shown.
- StRS-MDOKFSTUDIO-PREVIEW-001 to PREVIEW-018: walks test and accept their 28 paths; test/walks/preview.test.ts holds 27 of them.
- The walks found two defects, fixed here: an export started from a preview that was closed before the file was saved raised an error, and in edit mode a click on a link with no target scrolled the page to the top.
- SwRS-MDOKFSTUDIO-PREVIEW-053 (proposed): one criterion added for the second fix.
- SwRS-MDOKFSTUDIO-PREVIEW: the scenarios that no test marked now have one, and markers that named another scenario are moved or removed. PREVIEW-007 S4 and PREVIEW-045 S6 are marked too, after the correction of their texts (below).
- SwRS-MDOKFSTUDIO-PREVIEW-026, 027 and 028: the verification notes named a file that no longer exists.
- Verification: test/walks/preview.test.ts and the acceptance files rendering-core, layout-width, theme-zoom and toolbar-navigation of test/integration/acceptance/.

### Two scenarios corrected to what the preview shows: PREVIEW-007 S4 and PREVIEW-045 S6

Reason: CR-708. No test could mark these two scenarios, because the product does not do what they stated. The owner decided to keep the product behaviour and to correct the texts.

- SwRS-MDOKFSTUDIO-PREVIEW-007 S4 (proposed): a `{bibliography}` directive shows the generic placeholder with the warning "Directive {bibliography} is not available outside a full build.", not the text "Bibliography resolves at build time."; the renderer rule that held that text could not be reached and is deleted, with no change of what is shown. The verification note named a visual scenario that does not check this.
- SwRS-MDOKFSTUDIO-PREVIEW-045 S6 (proposed): in a 460 px pane with the table of contents open, the sticky band is reduced by the 16 px rail only, not by nothing. Its criterion and verification note say the same.
- Verification: test/core/render/renderReq.renderingCore.requirements.test.ts and test/page/stickyBandInChromium.test.ts.

### The requirements tooling moves to okf-schema 0.22.0: SwRS-MDOKFSTUDIO-DIAG-047 and PREVIEW-072 marked in their tests

Reason: CR-718. okf-schema 0.22.0 warns (W006) about a requirement in force that no marker names. Two requirements had tests that did not name them. No statement or scenario changes.

- SwRS-MDOKFSTUDIO-DIAG-047 (proposed): S1 is marked in test/core/render/plantUmlCache.test.ts.
- SwRS-MDOKFSTUDIO-PREVIEW-072 (proposed): S1 and S2 are marked in test/page/modules/firstClearance.test.ts.

### What is copied, dragged or exported holds no local path: SwRS-MDOKFSTUDIO-EDIT-141 new, EDIT-054, 055, 059, 060, 069 and PREVIEW-068 changed

Reason: CR-719. The HTML of a copy, of a drag and, for a PlantUML file, of an export carried the path of a file on the reader's disk. All requirements stay proposed.

- SwRS-MDOKFSTUDIO-EDIT-141 (proposed, new): a drag of selected content, of an image or of a link gives the cleaned HTML, and no address of a dragged image.
- SwRS-MDOKFSTUDIO-EDIT-060 (proposed): the copied HTML holds no `data-*` attribute and no local resource address; S3 new.
- SwRS-MDOKFSTUDIO-EDIT-055 (proposed): where the raw copy has no Markdown, the copy now holds the shown text and the cleaned HTML instead of being the browser's own (S3 new, S2 narrowed).
- SwRS-MDOKFSTUDIO-EDIT-054 S2, EDIT-059 S2 and EDIT-069 S3 (proposed): the same change, where they said the copy stays native.
- SwRS-MDOKFSTUDIO-PREVIEW-068 (proposed): the exported file holds no path of the reader's disk that the page holds; S4 new.
- Verification: test/page/localPathsInChromium.test.ts, test/page/runtimeRawCopy.test.ts, test/core/export/htmlExport.test.ts and test/visual/capture_raw_copy.py.
- After review: StRS-MDOKFSTUDIO-EDIT-010 (proposed) no longer says that a block selection or a selection only in chrome keeps the browser's copy (main path S1, constraints and diagram corrected to the behaviour); EDIT-059 S3 new, a selection wholly inside chrome puts no chrome text in the HTML; EDIT-141 S5 new and S3 widened, a dragged link gives no address of a file or of the webview.

## 2026-12-27

### The JAR pipeline starts Java headless: SwRS-MDOKFSTUDIO-DIAG-016 S1 and DIAG-044 S5 corrected

Reason: CR-704. With DISPLAY set and the display's authority file not passed to the process, Java ended with an AWTError ("Can't connect to X11 window server") before it drew, although the JAR only writes SVG; the first run of the JAR path in a real VS Code window on CI showed it. The product now gives java `-Djava.awt.headless=true`. Both requirements stay proposed; no approved requirement changes.

- SwRS-MDOKFSTUDIO-DIAG-016 (proposed): S1 and the detail note add the headless-mode property to the arguments of java.
- SwRS-MDOKFSTUDIO-DIAG-044 (proposed): the row of S5 said the JAR arguments hold only two Java properties, for the allowlist path and the size limit; they now hold a third, headless mode.
- Verification: test/core/render/plantUmlRenderer.test.ts (exact arguments), test/walks/diagrams.test.ts and test/integration/acceptance/diagrams.acceptance.ts (the arguments of the recorded starts of a real Java).

### The toolbar's theme button redraws the diagrams again with animations on: SwRS-MDOKFSTUDIO-DIAG-006, DIAG-022 and DIAG-031

Reason: CR-704. With animations on, the page colours fade after the toolbar's theme button, the diagram observers read the colours of the theme before, and nothing looked again at the end of the fade: PlantUML, Excalidraw and draw.io pictures, Mermaid edge labels and chart series colours kept the previous theme. The requirements already asked for the redraw; no rule, scenario or approved requirement changes.

- SwRS-MDOKFSTUDIO-DIAG-002, DIAG-006, DIAG-022 and DIAG-031 (proposed): motion.ts is added to the implementation, with the one observer the diagram kinds now share; it acts when the fade has ended.
- SwRS-MDOKFSTUDIO-DIAG-006 (proposed): the known issue and the criteria sentence saying the PlantUML theme observer has no unit test are removed.
- SwRS-MDOKFSTUDIO-DIAG-002, DIAG-006, DIAG-022 and DIAG-031 (proposed): the verification notes name the new tests.
- A drawing made while the colours fade is not left in the other theme: a chart drawn then no longer hides the change from the charts drawn before, and a second click within the fade redraws the drawing made during it.
- Verification: test/page/modules/plantumlPreview.test.ts, test/page/modules/mermaidPreviewEntry.test.ts, test/page/modules/vegaPreview.test.ts and test/page/modules/diagramRuntime.test.ts.

### Use case walks of the diagrams area, tested and accepted: SwRS-MDOKFSTUDIO-DIAG scenarios all marked, markers corrected

Reason: CR-704. The use cases of the diagrams area had no walk of their paths, and 31 scenarios of the area had no test marker. No approved requirement changes; one row of a proposed requirement is reworded.

- StRS-MDOKFSTUDIO-DIAG-001 to DIAG-008: walks test and accept their paths.
- SwRS-MDOKFSTUDIO-DIAG-003 S5 (proposed): the row on a chart replaced while it is drawn described a state that cannot happen, since drawings run one at a time; it now says the newer drawing starts after the running one ends.
- SwRS-MDOKFSTUDIO-DIAG-001 S6, DIAG-002 S5, DIAG-003 S5, DIAG-004 S4, DIAG-005 S2, DIAG-006 S2 and S5, DIAG-007 S1 and S2, DIAG-008 S5 and S6, DIAG-009 S1, DIAG-010 S2 and S5, DIAG-012 S2 and S5, DIAG-013 S1, S3, S4 and S6, DIAG-015 S4 and S5, DIAG-016 S4 to S6, DIAG-017 S1 and S6, DIAG-018 S7, DIAG-019 S5, DIAG-028 S3, DIAG-047 S1: the scenarios that no test marked now have one.
- SwRS-MDOKFSTUDIO-DIAG-001, 003, 007, 008, 009, 010, 012, 014, 016, 017, 018, 019, 022, 026, 028, 032, 035, 046 and 047: markers that named another scenario are moved or removed.
- SwRS-MDOKFSTUDIO-DIAG-012 and DIAG-036 (proposed): the verification notes name the session test of a message held while an editor is open, whose known issue is removed, and the click walked in a real window.
- Verification: test/walks/diagrams.test.ts, test/integration/acceptance/diagrams.acceptance.ts, test/integration/acceptance/diagrams.vsix.acceptance.ts and test/integration/realInput/liveChart.ts.

### Use case walks of the editing area, tested and accepted: StRS-MDOKFSTUDIO-EDIT-002 corrected, one Undo restores a whole editor session

Reason: CR-705. The use cases of the editing area had no walk of their paths, or a walk on part of the product. The walks found one defect, fixed here: each autosave of a block editor session was an undo step of its own, so one Undo gave back only the text of the last autosave.

- StRS-MDOKFSTUDIO-EDIT-001 to EDIT-019: walks test and accept their paths.
- StRS-MDOKFSTUDIO-EDIT-002 (proposed): the text said a reopened preview starts in the edit mode last chosen; a new preview starts in reading mode and only a reload of the same document keeps edit mode. Title, statement, user need, rationale and path S2 follow the product. This answers the owner question on the edit mode at reopen that this log left open; the owner answered it on 2026-12-26.
- SwRS-MDOKFSTUDIO-EDIT-013 (proposed): the writes of one block editor session ask for one undo step in the text editor that shows the document; the statement and S3 say that with no text editor showing the document each write is a step of its own, and S3 that a write the text editor refuses on the unchanged document is written as a workspace edit.
- SwRS-MDOKFSTUDIO-EDIT-002 and EDIT-036: the verification notes follow the new walks and checks.
- Verification: test/walks/editing.test.ts, test/walks/editing-palette.test.ts, test/integration/acceptance/block-editing.acceptance.ts, test/integration/acceptance/palette-slash.acceptance.ts, the checks added to the tests under test/integration/, test/session/blockReq.requirements.test.ts and test/host-vscode/documents.test.ts.

### Use case walks of the tables area, tested and accepted: SwRS-MDOKFSTUDIO-TABLE scenarios marked, verification notes and markers corrected

Reason: CR-706. The use cases of the tables area had no walk of their paths, and 70 scenarios of their SwRS had no test marker. No approved requirement changes; the walks found no product defect.

- StRS-MDOKFSTUDIO-TABLE-001 to TABLE-008: walks on the walk bench test each path, and tests in a real VS Code accept each use case, in test/walks/tables.test.ts, test/integration/ and test/integration/acceptance/table-editing.acceptance.ts.
- SwRS-MDOKFSTUDIO-TABLE: every scenario is now marked by a test; new tests in test/page/runtimeTableCellSession.test.ts and test/walks/tableCellLayout.test.ts.
- SwRS-MDOKFSTUDIO-TABLE-006 S6 (proposed): the host file dialog case is removed, as no action of the cell formatting group opens one.
- SwRS-MDOKFSTUDIO-TABLE-010 S4, TABLE-013 S4 and TABLE-015 S7 (proposed): the rows marked untested are now tested; the colour inserted from the bar escapes its pipes.
- SwRS-MDOKFSTUDIO-TABLE: verification notes that named a missing file or said untested where a test exists are corrected, and markers that named another scenario are moved or removed.
- SwRS-MDOKFSTUDIO-TABLE-014 S3 (proposed), corrected to the product: an emptied cell of a compact table keeps its width, and a filled one gets one space before the value and spaces up to that width, not single spaces; test/page/modules/markdownTable.test.ts checks both.
- SwRS-MDOKFSTUDIO-TABLE-003 S2 (proposed), corrected to the product: the row is not always taller with the cell editor, and can be shorter when the edited column grows wider; test/walks/tableCellLayout.test.ts checks it. The criterion on a shorter cell names only a cell that did not grow wider, as the visual check does.

### Use case walks of the review area: SwRS-MDOKFSTUDIO-REVIEW scenarios marked, verification notes corrected, REVIEW-019 S9 new

Reason: CR-707. The use cases of the review area had no walk of their paths, or a walk on part of the product. No StRS text changes; no scenario is removed. The walks found two defects, fixed here.

- StRS-MDOKFSTUDIO-REVIEW-001 to REVIEW-008: test/walks/review.test.ts walks 14 paths on the window in memory; path S1 of REVIEW-008 is walked in test/core/comments/reviewSkillReply.test.ts, where the test plays the agent with the commands of the review skill.
- The paths are accepted in real VS Code.
- SwRS-MDOKFSTUDIO-REVIEW-019 (stable): S9 new. Lines typed at the start of the line of a comments-file thread, or a whole line removed just above it, left the stored line where it was.
- SwRS-MDOKFSTUDIO-REVIEW-046 (stable): S1 states that the controls of edit mode between the markers of an in-file thread are not highlighted; an in-file thread around a whole block highlighted the insert-bar buttons.
- SwRS-MDOKFSTUDIO-REVIEW: the scenarios that no test marked now have one, and markers that named another scenario are moved or removed.
- SwRS-MDOKFSTUDIO-REVIEW-004, 008, 009, 010, 012, 013, 021, 023, 028, 030 and 033: verification notes corrected.
- Verification: test/walks/review.test.ts, test/core/comments/reviewSkillReply.test.ts, test/integration/acceptance/review-annotations.acceptance.ts, test/core/comments/anchoring.test.ts and test/page/modules/commentDocumentThreads.test.ts.

### Use case walks of the MyST area, tested and accepted: StRS-MDOKFSTUDIO-MYST-001 main path written, SwRS-MDOKFSTUDIO-MYST verification notes and markers corrected

Reason: CR-710. The use cases of the MyST area had no walk of their paths, or a walk on part of the product, and 32 scenarios had no test. No statement of a requirement changes, and one row is added to a scenario (SwRS-MDOKFSTUDIO-GFM-015 S8); the walks and the new tests found four defects, fixed here.

- StRS-MDOKFSTUDIO-MYST-001: path S1 is written under its "Main paths" heading. StRS-MDOKFSTUDIO-MYST-001 to the other use cases of the area: walks test and accept their paths.
- SwRS-MDOKFSTUDIO-MYST-024 S2 (text unchanged): a grid card showed its title above its header; it now shows the header first, as a card on its own.
- SwRS-MDOKFSTUDIO-MYST-005 S6 and S7 (text unchanged): context tags in a list item made no panel and were lost, and a GitHub alert between context tags hid itself or the text after it; a tag line with spaces around it, with text after the closing tag or with no closing tag no longer hides the text of its block. An included document gets the same panels.
- SwRS-MDOKFSTUDIO-MYST-030 (text unchanged): a `+++` line inside a container of an included document stopped the preview; it is now text, as in the document itself.
- SwRS-MDOKFSTUDIO-GFM-015 S8 (proposed, one row new): a closing tag alone on its line, of a tag opened above, ends the alert instead of being taken as a lazy continuation line.
- SwRS-MDOKFSTUDIO-MYST-015 S7 (text unchanged): a csv-table with no `:header:` and no `:header-rows:` had a header row.
- SwRS-MDOKFSTUDIO-MYST-001 to 005, 009, 012, 015, 016, 018 and 024: the verification notes name the tests that exist.
- Markers that named another scenario are moved (MYST-002, 003, 005, 006, 007, 009, 010, 011, 012, 014, 016, 017, 019 and 024).
- Verification: test/walks/myst.test.ts, test/integration/acceptance/myst.acceptance.ts, test/core/render/mystScenarios.test.ts, test/session/mystDiagnostics.requirements.test.ts and test/page/figureSizesInChromium.test.ts.

### Wiki links and citations of a long line are read in linear time: SwRS-MDOKFSTUDIO-PREVIEW-004 S4 and PREVIEW-011 S4 new

Reason: CR-701. A very long line of brackets, or a long citation key followed by a line break, held the preview for seconds. Both requirements stay proposed; no rendering changes.

- SwRS-MDOKFSTUDIO-PREVIEW-004 (proposed): S4 new, the search for wikilinks in a long line that closes none.
- SwRS-MDOKFSTUDIO-PREVIEW-011 (proposed): retitled "Parsing many directives and long lines stays fast with the same result", its statement widened from directives to citations, S4 new, known issue extended to the new in-memory patch of markdown-it-myst.
- Verification: test/core/render/wikiCitationCost.test.ts, test/core/render/scanEquivalence.test.ts and test/build/mystSourcePatches.test.ts.

### Use case walks of the workspace area: SwRS-MDOKFSTUDIO-WORK scenarios marked, verification notes corrected

Reason: CR-703. The use cases of the workspace area had no walk of their paths, or a walk on part of the product. No rule, scenario or approved requirement changes.

- StRS-MDOKFSTUDIO-WORK-001 to WORK-010: test/walks/workspace.test.ts walks 20 paths on the window in memory; path S1 of WORK-007 is tested on the manifest of the built VSIX.
- The paths are accepted in real VS Code. The walk of path S1 of WORK-006 found a defect, fixed here: after a window reload, a long side preview came back a few lines before the reading place when the editor's sticky scroll was on.
- SwRS-MDOKFSTUDIO-WORK-020 (proposed): S3 gains the side preview restored after a window reload, which takes its saved line while the editor still shows it; test/session/lifeReq.requirements.test.ts and test/integration/reloadReading.ts check it.
- SwRS-MDOKFSTUDIO-WORK: the scenarios that no test marked now have one, and markers that named another scenario are moved.
- SwRS-MDOKFSTUDIO-WORK-003, 008, 009 and 019: verification notes corrected.
- Verification: test/walks/workspace.test.ts, test/integration/acceptance/lifecycle-sync.acceptance.ts, test/security/installAndPackage.test.ts and test/host/lifeReq.scenarios.requirements.test.ts.

### Use case walks of the delivery area, tested and accepted: SwRS-MDOKFSTUDIO-DELIV verification notes and markers corrected

Reason: CR-700. The use cases of the delivery area had no walk of their paths, or a walk on part of the product. No rule, scenario or approved requirement changes; the walks found one defect of the Copilot canvas, fixed here.

- StRS-MDOKFSTUDIO-DELIV-001 to DELIV-007: walks test and accept their paths; DELIV-005 to 007 are walked on the built plugin, in test/embed/copilotCanvasWalks.test.ts.
- SwRS-MDOKFSTUDIO-DELIV-045 S3 (proposed, text unchanged): the canvas accepted a reply to a resolved thread, and now refuses it; a test in test/node-services/copilotCanvas.test.ts checks it, and a repeat of a reply saved before the thread was closed still returns that reply and writes nothing.
- SwRS-MDOKFSTUDIO-DELIV-001 S2, DELIV-004 S2, DELIV-009 S2, DELIV-012 S7, DELIV-030 S3 and S4: the scenarios that no test marked now have one.
- SwRS-MDOKFSTUDIO-DELIV-013 and DELIV-015: markers that named another scenario are moved or removed.
- SwRS-MDOKFSTUDIO-DELIV-042 to DELIV-045 (proposed): the verification notes name the plugin walks.
- Verification: test/walks/delivery.test.ts, test/integration/acceptance/rendering-core.acceptance.ts, test/build/test_release_walk.py, test/site/siteLayout.browser.test.ts, test/site/cfmSpec.browser.test.ts and test/embed/copilotCanvasWalks.test.ts.

### A reader picks an element of a Mermaid flowchart to comment it: SwRS-MDOKFSTUDIO-REVIEW-091 and REVIEW-092 new, StRS-MDOKFSTUDIO-REVIEW-002 approved again

Reason: CR-698. The preview showed a thread on a box, an arrow or a subgraph (CR-696) but could not create one.

- StRS-MDOKFSTUDIO-REVIEW-002 (approved, approved again by its owner): the normative statement and the description name a diagram element, the line of the rationale says that picking an element comments on it, and path S1 step 1 gains the option of REVIEW-091.
- SwRS-MDOKFSTUDIO-REVIEW-091 (new, proposed, derives from StRS-MDOKFSTUDIO-REVIEW-002): the outline of the element under the pointer, the pick, the comment written on it and where nothing is offered.
- SwRS-MDOKFSTUDIO-REVIEW-092 (new, proposed, derives from StRS-MDOKFSTUDIO-REVIEW-002): Set target on a picked element.
- SwRS-MDOKFSTUDIO-REVIEW-010, REVIEW-012, REVIEW-014, REVIEW-015, REVIEW-062, REVIEW-063, REVIEW-064, REVIEW-076, REVIEW-084, REVIEW-085 and REVIEW-089 (proposed): clicks on a flowchart, the button of a picked element, the diagram target in the messages and in the host, and how a comment on an element follows its passage and keeps its text.
- Verification: test/session/diagramCreate.test.ts, test/session/threadChangeSession.test.ts, test/core/protocol/pageToHost.test.ts, test/page/diagramPickInChromium.test.ts, test/page/runtimeCommentKeptText.test.ts, test/visual/diagramPickScenarios.ts and test/integration/realInput/diagramPick.ts.

## 2026-12-26

### The audit covers every shipped npm package: SwRS-MDOKFSTUDIO-DELIV-052 new

Reason: CR-699. `just audit` skipped development dependencies, so it did not see the advisories of packages that ship in the VSIX, the embed package or the Copilot canvas plugin, Excalidraw and its dependencies among them.

- SwRS-MDOKFSTUDIO-DELIV-052 (new, proposed, derives from StRS-MDOKFSTUDIO-TRUST-006): `just audit` fails on a high or critical advisory of an npm package whose code is in one of the three, and on a record of `scripts/audit-exceptions.json` that is no longer right.
- Verification: test/build/auditShipped.test.ts and test/embed/shippedLists.test.ts.

### A thread on an element of a Mermaid flowchart is read and shown: SwRS-MDOKFSTUDIO-REVIEW-087 to REVIEW-090 new, ten requirements updated

Reason: CR-696. A review thread could name a passage of a code block or frames on a picture, not a box, an arrow or a subgraph of a diagram. No approved requirement changes.

- SwRS-MDOKFSTUDIO-REVIEW-087 to REVIEW-090 (new, proposed, derive from StRS-MDOKFSTUDIO-REVIEW-002, REVIEW-087 and REVIEW-088 from REVIEW-005 too): the diagram target format, finding the element again, its highlight that opens the thread, and the element that is not found or not drawn.
- SwRS-MDOKFSTUDIO-REVIEW-010, REVIEW-027, REVIEW-047 (S8 new), REVIEW-057, REVIEW-064, REVIEW-075 (proposed): the highlight of an element opens and hides like the other marks, the thread is posted and never orphaned, `diagram` is a known target kind, and a diagram thread takes no code passage and no frame.
- SwRS-MDOKFSTUDIO-REVIEW-080 (proposed): retitled "The comment CLI lists threads with their target", its statement names the diagram target, S4 new; REVIEW-053 and StRS-MDOKFSTUDIO-REVIEW-008 quote the new title.
- SwRS-MDOKFSTUDIO-DELIV-013, DELIV-038 and DELIV-040 (proposed): the site has cfm/0.2/, the examples of every version are rendered, and an element of a diagram without a highlight stops the build.
- Verification: test/core/comments/diagramTarget.test.ts, test/core/comments/flowchartSourceCost.test.ts, test/page/flowchartElementsInChromium.test.ts, test/page/diagramElementsInChromium.test.ts, test/page/modules/commentDiagramTargets.test.ts, test/session/diagramComments.test.ts, test/build/test_review_skill.py, test/core/render/cfmSpecExamples.test.ts and test/site/cfmSpec.browser.test.ts.

### Vendored pins show as text, `.env` files are ignored and left out of the VSIX: SwRS-MDOKFSTUDIO-DELIV-050 and DELIV-051 new, DELIV-031 S3 and S4 extended and S5 new

Reason: CR-695. Git treated the files that hold the pinned versions and checksums of `vendor/` as binary, and no ignore rule named `.env`, which the justfile loads.

- SwRS-MDOKFSTUDIO-DELIV-050 (new, proposed, derives from StRS-MDOKFSTUDIO-TRUST-006): git ignores `.env` and `.env.*` in every folder; marker companion src/core/security/environmentIgnore.markers.ts.
- SwRS-MDOKFSTUDIO-DELIV-051 (new, proposed, derives from StRS-MDOKFSTUDIO-TRUST-006): git shows a text diff of every vendored file but the two large minified ones; marker companion src/core/security/vendorAttributes.markers.ts.
- SwRS-MDOKFSTUDIO-DELIV-031 (proposed): S3 lists `**/.env` and `**/.env.*`, S4 the refusal of a `.vscodeignore` without them, and S5 (new) the listing of the packaging tool, which leaves the `.env` files out; statement unchanged. SwRS-MDOKFSTUDIO-DELIV-034 already refuses a `.env` that reaches the VSIX.
- Verification: test/build/repositoryFiles.test.ts, test/security/builtPackage.test.ts and test/security/package-contract.test.ts.

### Use case walks of the trust area and the installed VSIX window: SwRS-MDOKFSTUDIO-DELIV-035 S1 and S5 extended

Reason: CR-697. The main paths of the trust StRS had no test that walks them as a user does, and no test ran the Studio installed from its VSIX.

- SwRS-MDOKFSTUDIO-DELIV-035 (proposed): S1, a row on the installed VSIX window, which the acceptance test of that window now marks; S5, part 3 of the visual stage runs the use case walks; statement unchanged.
- The nine main paths of TRUST-001 to TRUST-007 now have a test and an acceptance marker; test/page/chartCsp.test.ts names SwRS-MDOKFSTUDIO-TRUST-006#S2 instead of S3.
- Verification: test/walks/trust.test.ts, test/security/installAndPackage.test.ts, test/integration/acceptance/trust-security.vsix.acceptance.ts, test/build/test_workflows.py and test/build/visualScope.test.ts.

### A document larger than the render caches is not rendered again whole: SwRS-MDOKFSTUDIO-WORK-015 S19 added

Reason: CR-687. Each of the chunk, sanitize and highlight caches held a fixed number of entries, so a document with more of them lost every entry before it was read again, and each edit computed the whole document.

- SwRS-MDOKFSTUDIO-WORK-015 (proposed): S19, a one-word edit in a document of more than 256 chunks; the memory rule of the three caches is in the verification notes. `renderChunkedDocument`, `rewriteSphinxHtmlChunks` and the eviction at the end of a render get their markers.
- SwRS-MDOKFSTUDIO-GFM-007 (proposed): the internal note on the highlight cache states the new rule; statement and scenarios unchanged.
- Verification: test/core/render/cacheBound.test.ts, test/core/render/cacheBoundMemory.test.ts and test/build/bundleSplit.test.ts.

### Placing the blank-line blocks reads the page a fixed number of times: SwRS-MDOKFSTUDIO-EDIT-049 S8 added

Reason: CR-692. In edit mode, placing the blank-line blocks of runs inside quotes, admonitions, lists and cards read all the mapped blocks of the page again for each run, so the number of reads grew with the number of runs.

- SwRS-MDOKFSTUDIO-EDIT-049 (proposed): S8, a new boundary scenario, the number of reads of the page does not grow with the number of runs or of blocks; statement unchanged.
- Verification: test/page/runtimeBlankLinesContainers.test.ts.

### A click on a block and a key in edit mode read the page a bounded number of times: SwRS-MDOKFSTUDIO-EDIT-005 S12, EDIT-038 S6 and EDIT-024 S9

Reason: CR-685. After a click on another block with changed text, on each structural key and after a move inside an admonition, the page read all its mapped blocks once per block, so the time grew with the square of the number of blocks.

- SwRS-MDOKFSTUDIO-EDIT-005 S12, SwRS-MDOKFSTUDIO-EDIT-038 S6 and SwRS-MDOKFSTUDIO-EDIT-024 S9 (all proposed): new boundary scenarios, the number of reads of the page's blocks does not grow with the number of blocks; statements unchanged.
- Verification: test/page/runtimeBoundedPageScans.test.ts.

### Labels and a long line of tags are read in linear time: SwRS-MDOKFSTUDIO-MYST-010 S5 and SwRS-MDOKFSTUDIO-WORK-015 S18 added

Reason: CR-686. Giving the anchor icons their ids searched the whole page once for each label, and each tag never closed of a line was read to the end of the line: thousands of either held the preview for seconds. The rendered pages are unchanged.

- SwRS-MDOKFSTUDIO-MYST-010 (proposed): S5, a document with thousands of labels; `resolveAnchorIds` gets its marker. Known issue recorded: a label written more than once in a document repeats its id.
- SwRS-MDOKFSTUDIO-WORK-015 (proposed): S18, a long line of tags never closed.
- Verification: test/core/render/scanCost.test.ts and test/core/render/scanEquivalence.test.ts.

### An exported HTML file makes no remote request: SwRS-MDOKFSTUDIO-PREVIEW-067 S5 and TRUST-009 S8

Reason: CR-688. A chart of the document could put a remote address in the exported file, and opening the file then contacted the server. No script ran.

- SwRS-MDOKFSTUDIO-PREVIEW-067 (proposed): the statement and description add that nothing in the file makes a remote request when it is opened; new scenario S5 (the policy the file carries, the removed references, animation values included, and what stays); the kept row of S4 says which animation value stays.
- SwRS-MDOKFSTUDIO-TRUST-009 (proposed): new scenario S8 (a url() of an SVG paint attribute and a remote reference of an SVG image or use are removed from the preview).
- Verification: test/core/export/htmlExport.test.ts, test/page/htmlExportRemote.test.ts and test/security/html-policy.test.ts.

### The Copilot canvas texts limit what a comment can ask: SwRS-MDOKFSTUDIO-DELIV-045 S4 added

Reason: CR-691. The annotation notification and the description of the `comments` action called the comments untrusted data without saying what Copilot may do because of them.

- SwRS-MDOKFSTUDIO-DELIV-045 (proposed): the statement gets a clause and S4 is added: both texts say that file content can ask only for an edit of that file or a reply, name the picture exception and send anything else to the chat.
- Verification: test/node-services/copilotCanvas.test.ts.

### The release is built by a job that cannot publish: SwRS-MDOKFSTUDIO-DELIV-049 added, DELIV-047 and DELIV-006 updated

Reason: CR-690. One job of **Release VSIX** installed every dependency, built the VSIX and held the token that publishes it.

- SwRS-MDOKFSTUDIO-DELIV-049 (new, proposed, derives from StRS-MDOKFSTUDIO-DELIV-002): `package` builds with a read-only token and no environment; `publish` checks the sha256 of each file, then publishes; a dry run runs `package` only.
- SwRS-MDOKFSTUDIO-DELIV-047 (proposed): `comment-issues` runs once `publish` succeeded.
- SwRS-MDOKFSTUDIO-DELIV-006 (proposed): S2 and its criteria name the two jobs; behaviour unchanged.
- SwRS-MDOKFSTUDIO-DELIV-042 (proposed): text unchanged; its test lists the new job, and no job publishes the plugin.
- Verification: test/build/test_release_split.py, test/build/test_workflows.py, test/build/test_release_comment_job.py and test/build/test_release_copilot_plugin_job.py.

### The review skill limits what a watched file can ask: SwRS-MDOKFSTUDIO-REVIEW-086 added, DELIV-002 S2 extended, StRS-MDOKFSTUDIO-REVIEW-008 path updated

Reason: CR-689. The review skill told the agent to act on any comment or text addressed to it and set no limit on the action.

- SwRS-MDOKFSTUDIO-REVIEW-086 (new, proposed): the content of a watched file can ask only for an edit of the watched files and a reply; anything else is asked in the chat.
- SwRS-MDOKFSTUDIO-DELIV-002 (proposed): S2 gets one row, the canvas reference of the writing skill states the limit.
- StRS-MDOKFSTUDIO-REVIEW-008 (proposed): step 3 of path S1 names SwRS-MDOKFSTUDIO-REVIEW-086.
- Verification: test/build/test_review_skill.py and test/core/render/writingSkill.test.ts.

### Long lines and runs of labels are read in linear time: SwRS-MDOKFSTUDIO-WORK-015 S20 and MYST-010 S6 added

Reason: CR-693. Cutting a large document into chunks read one long line of `[^`, of `[` or of spaces after `:name:` again from each of its places, and placing the anchor icons went through the whole run of labels once per label, so the time of each grew with the square of the length.

- SwRS-MDOKFSTUDIO-WORK-015 (proposed): S20 states that the work to cut a large document with such a line grows in proportion to its length, with the same cuts; statement unchanged.
- SwRS-MDOKFSTUDIO-MYST-010 (proposed): S6 states that the work to place the icons of thousands of consecutive labels grows in proportion to their number, with the same icons in the same order; statement unchanged.
- Verification: test/core/render/longLineCost.test.ts, test/core/render/scanEquivalence.test.ts.

## 2026-12-25

### A hostile C# line no longer holds up the preview: SwRS-MDOKFSTUDIO-GFM-007 S13 added

Reason: CR-684. A short C# line that repeats a part of a type with spaces took about a minute to colour at 140 characters, the time doubling with each repeated piece; so did nested tuples and type arguments five brackets deep and a binary literal with many `_`. A long run of spaces inside a class took its cube, as did several long runs split by words, and, with Shiki 4.8.1, a long name then a long run in a block that starts with U+200B. The coloured length of 3,000 bounded none of them.

- SwRS-MDOKFSTUDIO-GFM-007 (proposed): S13 states that such lines are coloured in seconds at most, with the colours of the C# grammar of Shiki; the known issue on C# is narrowed to very long names in a non-Latin script (4.1 to 7.2 s for one 3,000-character line, as with the published grammar), which S13 does not cover; statement unchanged.
- Verification: test/core/render/csharpGrammar.test.ts.

### Test suites run without the MaxListenersExceededWarning: SwRS-MDOKFSTUDIO-DELIV-048 verification notes

Reason: CR-681. Every suite run by `scripts/node-test.mjs` printed `MaxListenersExceededWarning`, Node putting 4 `end` listeners on its event stream for each of the three reporters.

- SwRS-MDOKFSTUDIO-DELIV-048 (proposed): the verification notes say that `scripts/node-test-spec.mjs` prints the signal line with the spec report and why the runner has two reporters; statement and scenarios unchanged.
- Verification: test/build/testFileLimit.test.ts.

### The linear-time limits are read on processor time: SwRS-MDOKFSTUDIO-GFM-013 S7 and REVIEW-021 S7

Reason: CR-682. The tests of these limits measured the clock, so they failed on a loaded machine while the code did the same work. Processor time of the thread does not count the time the thread waits for a processor.

- SwRS-MDOKFSTUDIO-GFM-013 (proposed): the S7 rows and the acceptance criteria say processor time; the limits are unchanged.
- SwRS-MDOKFSTUDIO-REVIEW-021 (proposed): S7 says processor time; the limit is unchanged.
- Verification: test/core/render/bareAddresses.test.ts, test/core/render/bareUrlAutolink.test.ts and test/core/comments/anchoring.test.ts.

## 2026-12-24

### Replace in the find bar shows the next match: SwRS-MDOKFSTUDIO-PREVIEW-042 S9 added and S4 reworded, PREVIEW-043 S8 added, WORK-020 S4 extended

Reason: CR-679. After Replace the next match was often left out of the window, the content update putting the page back at its reading place; replacing the last match did not go back to the first one, and a replacement by the same text stayed on the replaced match.

- SwRS-MDOKFSTUDIO-PREVIEW-042 (proposed): S9 states which match is current after Replace and what the page shows; the S4 row on a content update applies to updates other than a Replace of the bar.
- SwRS-MDOKFSTUDIO-PREVIEW-043 (proposed): S8, a replacement that leaves the source as it is writes nothing.
- SwRS-MDOKFSTUDIO-WORK-020 (proposed): the S4 rows say that the next match after Replace is shown over the anchor of the new render.
- Verification: test/page/modules/findBar.test.ts, test/page/ownScroll.test.ts, test/session/findReplace.test.ts, test/host-web/findReplaceInChromium.test.ts and test/integration/findInPreview.test.ts.

### Edit mode measures the zone when it is turned on: SwRS-MDOKFSTUDIO-EDIT-138 S1 extended, SwRS-MDOKFSTUDIO-WORK-015 verification notes

Reason: CR-676. After a scroll inside the measured zone, edit mode built the handles of the zone of the earlier position, while a content patch (an undo) builds those of the current one: the page after an undo was not the loaded one, and nine cases of the edit equality tests were to-dos.

- SwRS-MDOKFSTUDIO-EDIT-138 (proposed): S1 says that edit mode turned on after a scroll builds the handles of the zone around the current position, once, without moving the page.
- SwRS-MDOKFSTUDIO-WORK-015 (proposed): the verification notes say that the Studio cases of the two shipped documents count (S13).
- Verification: test/page/editHandlesNearViewportInChromium.test.ts and test/host-web/editEqualityInChromium.test.ts.

### The page stays in place when the focus moves or is given back: SwRS-MDOKFSTUDIO-WORK-020 S4, PREVIEW-041 S1 and EMBED-022 S5 extended, verification notes of MDEXT-006, MYST-023, GFM-010, FM-026 and REVIEW-030

Reason: CR-677. A focus move made right after a height change was taken back to the stored anchor, so the focused element left the window, and closing the find bar or a dialog scrolled the page to the element that took the focus back.

- SwRS-MDOKFSTUDIO-WORK-020 (proposed): the S4 row of the page's own scrolls names the focus moves the reader asks for; the Known issue on the scrolls of the browser no longer mentions the `focus()` calls of the page.
- SwRS-MDOKFSTUDIO-PREVIEW-041 (proposed): S1, closing the find bar gives the focus back without scrolling to it.
- SwRS-MDOKFSTUDIO-EMBED-022 (proposed): S5, closing a confirmation or a picker gives the focus back without scrolling to it.
- SwRS-MDOKFSTUDIO-MDEXT-006, MYST-023, GFM-010, FM-026 and REVIEW-030 (proposed): verification notes only.
- Verification: test/page/ownScroll.test.ts, test/page/ownScrollInChromium.test.ts, test/page/modules/findBar.test.ts and test/page/hostDialogs.test.ts.

### Code colours no longer depend on time, and the tests that failed under load: SwRS-MDOKFSTUDIO-GFM-007 S10, S11 and S12 added, DELIV-033 S8 added, WORK-057 and WORK-004 changed

Reason: CR-678. Tests failed once under load; two of them because part of a code line was left plain, cut by the clock limit of the highlighter (500 ms a line), and the cut result was cached.

- SwRS-MDOKFSTUDIO-GFM-007 (proposed): new S10, the colours do not depend on the time the machine takes, and S11, a line over the coloured length of its language (3,000 UTF-16 code units, 20,000 in JSON) is shown whole as plain text while the other lines keep their colours, and S12, that length is 1,000 in Markdown, Haml and a block of any language but JSON with a Ruby `HAML` heredoc; statement unchanged. New Known issue: the length does not bound some C# lines. With no clock, a contrived line costs far more than its length says: measured, one theme pair, `~~<**` repeated in Markdown took over 10 s at 2,000 characters and `enum ` repeated in C++ about 30 s at 20,000.
- SwRS-MDOKFSTUDIO-WORK-057 and SwRS-MDOKFSTUDIO-WORK-004 (proposed): the criterion that an abort settles in under 50 ms is replaced by "the abort does not wait for the render"; a time bound measured how busy the machine was.
- SwRS-MDOKFSTUDIO-DELIV-033 (proposed): new S8, an installed gitleaks that gives no version is named with why (not there, cannot be started, exit code, no answer within 60 s).
- SwRS-MDOKFSTUDIO-DELIV-048 (proposed): new S3, the runner stops a recorded process only while it is still its child, so never one that got the id of an ended file, however long the parent takes to read, and S4, a test file ended by a signal is named with the signal.
- Verification: test/core/render/highlight.test.ts, test/node-services/renderWorker.test.ts, test/build/testFileLimit.test.ts and test/build/test_gitleaks_pin.py.

### Equality tests: a document with nothing to edit fails, and a change to one runs them: SwRS-MDOKFSTUDIO-DELIV-035 S5 extended, SwRS-MDOKFSTUDIO-WORK-015 verification notes

Reason: CR-673. `docs/user/review-comments.md` gave the edit equality tests no paragraph to edit, so its tests passed without testing anything, and a pull request that changed only a shipped document of the tests did not run them.

- SwRS-MDOKFSTUDIO-DELIV-035 (proposed): S5 gets the two verdicts of `just ci-visual-scope` (`visual` and `equality`), the list `scripts/equality-scope-paths.txt`, the `equality` job's own condition and the two cases in which `checks` accepts skipped jobs.
- SwRS-MDOKFSTUDIO-WORK-015 (proposed): the verification notes say that a corpus document with nothing to edit fails (S13).
- Verification: test/page/editEqualitySharding.test.ts, test/build/visualScope.test.ts, test/build/test_visual_scope.py and test/build/test_equality_job.py.

## 2026-12-23

### PlantUML's SVG has no failure mark: two Known issues added and one narrowed in SwRS-MDOKFSTUDIO-DIAG-008

Reason: CR-672, following the investigation CR-525, which looked in the built-in engine's SVG for a more reliable failure signal than the words of its error picture and found none. The requirement did not say so, and one of its Known issues said that failing diagrams count as drawn that the Studio reports as failed.

- SwRS-MDOKFSTUDIO-DIAG-008 (proposed): new Known issue, the engine writes no mark in its SVG that tells an error picture from a drawn diagram (examined with @plantuml/core 1.2026.9).
- SwRS-MDOKFSTUDIO-DIAG-008: new Known issue, the engine's picture of one source can differ from one draw to the next (84 of 2842 renders with 1.2026.9).
- SwRS-MDOKFSTUDIO-DIAG-008: the Known issue "A failed diagram counts as drawn when its source also writes its message" is narrowed, it now names some of the forms that still end in the state error, without claiming to be all of them.
- Check of those seven forms with the bundled engine, @plantuml/core 1.2026.10, at commit ea6babe6, in the preview page, light and dark: the banner in the line that fails, on the @start line and in the link tooltip of a title, the unsupported kind on the @start line, and EBNF in a rule, a title and a comment after the rule that fails all end in the state error (14 renders of 14). All seven are kept in the sentence. They are not the only ones: a link tooltip in a message or a note before the failing line, and EBNF in a legend, a header or a caption after the failing rule, also end in the state error (10 renders of 10, same engine and commit).
- No behaviour, statement, scenario or approved requirement changes.

### A test file that does not end is stopped, and the release adds the pull request numbers: SwRS-MDOKFSTUDIO-DELIV-048 added, DELIV-019 changed

Reason: CR-670. On Windows `just check` did not end when a test file left its process alive, and each pull request needed a push for its number in the changelog.

- SwRS-MDOKFSTUDIO-DELIV-048 (proposed, new, under StRS-MDOKFSTUDIO-DELIV-002): a test file of the unit, contract, security or clip-kit suite still running after 30 minutes is stopped with its processes and named.
- SwRS-MDOKFSTUDIO-DELIV-019 (proposed): the release also adds the pull request number, prints each title, lists the lines with none and writes nothing when GitHub does not answer; title, statement, S1 and S2.
- Verification: test/build/testFileLimit.test.ts and test/build/test_changelog_refs.py.

### The long CI jobs of a pull request are split: SwRS-MDOKFSTUDIO-DELIV-035 S5 extended, SwRS-MDOKFSTUDIO-DELIV-024 S7 added

Reason: CR-669. The CI of a pull request waited for its two longest jobs, the last part of the visual stage with the edit equality tests and the Windows static job. The equality tests get their own job in four shards and each static job hands `unit` to a job of its own.

- SwRS-MDOKFSTUDIO-DELIV-035 (proposed): title, statement and the title of S5 cover the static and equality jobs; S5 gets the four static jobs and their scopes, the four equality shards, the visual jobs without them and six skipped jobs outside the visual scope.
- SwRS-MDOKFSTUDIO-DELIV-024 (proposed): new boundary scenario S7, `STUDIO_STEPS_ONLY` keeps the named steps and their prerequisites and refuses a name that is not a step of the run.
- Verification: test/build/test_check_runner.py, test/build/test_visual_scope.py, test/build/test_workflows.py, test/build/test_equality_job.py and test/build/equalityJobs.test.ts.

### The requirements home shows the radio list as its example again, with coloured and numbered excerpts: SwRS-MDOKFSTUDIO-DELIV-001 S1 reworded

Reason: CR-674. When okfreq started to write the home page, the example became the first requirement it could show and its excerpts plain code blocks. okf-schema 0.21.0 takes the example from `report_example` of `requirements/config.yml` and writes numbered, coloured excerpts with the marker line highlighted.

- SwRS-MDOKFSTUDIO-DELIV-001 (proposed, normative text untouched): S1 says the example is the requirement the configuration names and how its excerpts show; the Known issue about line numbers and the highlighted line is removed; Verification notes updated.
- SwRS-MDOKFSTUDIO-MDEXT-005 (text untouched): the implementation marker in `src/core/render/attributeShift.ts` moved below the doc comment of its function, so that the excerpt shows the function.
- Verification: test/site/requirementsSite/chunks.test.ts and test/site/siteLayout.browser.test.ts.

### A scroll the page makes on purpose is kept after a height change: SwRS-MDOKFSTUDIO-WORK-020 S4 rows added, one Known issue replaced

Reason: CR-675. Right after a height change, a scroll the page made itself (a find match, a selected block, a heading of the contents column) was taken for the layout's and undone before it was reported; a find match in a folded section stayed far below the window, the unfolding being the height change.

- SwRS-MDOKFSTUDIO-WORK-020 (proposed, normative text untouched): S4 gains the rows of the page's own scroll, kept and reported, and of the one that moves nothing; the row of the layout's scroll now excludes a scroll the page made on purpose; the Known issue about the page's own scrolls is replaced by one about the scrolls the browser makes by itself and the `focus()` calls.
- SwRS-MDOKFSTUDIO-PREVIEW-042, PREVIEW-038 and WORK-033 (normative text and scenarios untouched): verification notes.
- Verification: test/page/ownScroll.test.ts and test/page/ownScrollInChromium.test.ts.

### A comment typed while the document changes is kept: SwRS-MDOKFSTUDIO-REVIEW-084 and 085 added

Reason: CR-671. A comment was refused, and the typed text stuck in its box, whenever the document had changed since the box was opened; a reload or a removed thread lost the text; the Copilot canvas stopped on a kept draft for a change of other lines.

- SwRS-MDOKFSTUDIO-REVIEW-084 (new, proposed): a new comment follows its passage, else it is a conflict that writes nothing. A passage with no certain place is followed only when its own paragraph, list item, table row or code block was edited around it and keeps other words, never into another one; a replaced block, sentence, cell or line, and any doubt, is a conflict.
- SwRS-MDOKFSTUDIO-REVIEW-085 (new, proposed): the typed text is kept through a conflict, a reload, a removed thread and hidden comments.
- StRS-MDOKFSTUDIO-REVIEW-002 (approved): the sentence on a document that changed is replaced and one on kept text is added, as approved for CR-671.
- StRS-MDOKFSTUDIO-DELIV-006 and SwRS-MDOKFSTUDIO-DELIV-044: a competing canvas save is applied again when certain, else the draft is kept; SwRS-MDOKFSTUDIO-DELIV-045 S1: such a comment is notified once.
- SwRS-MDOKFSTUDIO-REVIEW-048: new scenarios S8 (an action is planned again on a moving document) and S9 (short reasons for file errors); the warnings name the action.
- SwRS-MDOKFSTUDIO-REVIEW-013, 015, 017, 018, 027, 038, 049, 050, 069, TRUST-012, 013 and 016: the new refusals, messages and protocol messages.
- Verification: test/core/comments/followPassage.test.ts, mergeEdit.test.ts, test/session/concurrentComments.test.ts, commentBoxes.test.ts, commentFailureMessages.test.ts, test/page/modules/commentKeptText.test.ts, test/page/runtimeCommentKeptText.test.ts, test/node-services/copilotCanvas.test.ts, test/embed/copilotCanvas.test.ts and test/integration/commentDraftWindow.ts.

### The comment box opens on a page that holds a MyST comment line: SwRS-MDOKFSTUDIO-REVIEW-014 S8 added

Reason: CR-667. A MyST `% text` line leaves a comment node in the page, and the reading of a selection failed on it: on a page ending in such a line the Comment button showed and the box did not open, and the raw copy did not take over the copy.

- SwRS-MDOKFSTUDIO-REVIEW-014 (proposed): new boundary scenario S8, the two ends are sent as on the same page without that line; the Known issue about this line is removed.
- SwRS-MDOKFSTUDIO-EDIT-055 (proposed, normative text untouched): a Detail line, a `% text` line in the page does not stop the raw copy.
- SwRS-MDOKFSTUDIO-REVIEW-046 (proposed, normative text untouched): new Known issue, a passage that ends in a paragraph, list, quote, `:::` note, definition list or table which a `% text` line follows, outside it and with no blank line, is refused.
- Verification: test/page/percentCommentLineInChromium.test.ts and test/page/modules/commentCompose.test.ts.

### Crafted Markdown is read in linear time: one scenario added to eight SwRS

Reason: CR-666 (finding cyber-medium-2). Scans of the renderer took time quadratic or worse on long runs of spaces, digits, brackets or unclosed tags and on toctree glob entries with many wildcards. They now take time proportional to the text and the pages are unchanged, with one exception: a glob entry with a class that starts with `]` now lists no document.

- SwRS-MDOKFSTUDIO-MYST-017 S7, PREVIEW-014 S6, DIAG-021 S6, MYST-014 S7, MYST-005 S9, EDIT-005 S10, PREVIEW-012 S9, REVIEW-064 S9 (all proposed): new boundary scenarios, one per bounded scan.
- SwRS-MDOKFSTUDIO-MYST-014 S8: new refusal scenario, the class that starts with `]`.
- SwRS-MDOKFSTUDIO-MYST-017: new Known issue, the lines of strikethrough, display math, substitutions and inline attributes are still found by reading the block again for each of them.
- SwRS-MDOKFSTUDIO-PREVIEW-012 and REVIEW-064: new Known issues, the Markdown parser is quadratic on many inline tags in one paragraph (closed, or never closed with attributes), and a few thousand elements never closed overflow the stack.
- Verification: test/core/render/linearScans.test.ts, test/core/render/scanEquivalence.test.ts, test/core/render/documentGlob.test.ts and test/core/render/disallowedHtml.test.ts.

### The threads of a large Markdown source are read with one scan: SwRS-MDOKFSTUDIO-REVIEW-045 S9 added

Reason: CR-668. Reading the threads scanned the whole document and listed its comments once per thread, and the marker repair on save listed them once per thread, so Save was slow with many threads stored in the Markdown. One scan and one list now serve all the threads of a read, and the marker repair takes the same two; what is read and what is written are unchanged.

- SwRS-MDOKFSTUDIO-REVIEW-045: new scenario S9, one read makes as many whole-document scans and comment listings for many threads as for a few.
- SwRS-MDOKFSTUDIO-REVIEW-055 (normative text and scenarios untouched, verification note added): the repair's count does not grow with the threads for a start marker before its word in the middle of a line, a start marker alone on the line above a paragraph line, and a whole-block passage. It still grows for other markers already in place (at the start of a heading, after a footnote mark, after a task box), which get a full check each.
- Verification: test/core/comments/inFileReadCost.test.ts.

## 2026-12-22

### A diagram near the viewport is drawn before the ones that waited, a failed preparation does not repeat: SwRS-MDOKFSTUDIO-DIAG-003 S8 extended, S9 added

Reason: CR-661. The diagram queue chose the next diagram only inside the oldest request, so a diagram the writer had just edited, on screen, waited behind every offscreen diagram already queued, and a request given as a function was not even observed while it waited. A `beforeTurn` that threw or rejected also made the queue start again in a microtask, without end.

- SwRS-MDOKFSTUDIO-DIAG-003 (proposed): S8 has a row for the edited diagram near the viewport; S4 and S5 speak of the drawing in progress (no drawing starts before it finishes; the requests are drawn in order, except the diagrams near the viewport); new scenario S9, a failed preparation drops the waiting requests, is reported once and a later request is tried again; the Verification notes name the new tests and the Criteria say "drawings never overlap".
- Known issue added: a function given to the queue that throws when it is read still makes the queue try again without end.
- Checked, no text change: SwRS-MDOKFSTUDIO-DIAG-009 (its order is the PlantUML renderer's own queue), DIAG-022 and DIAG-031 (redraw on a theme change).
- Verification: test/page/modules/diagramQueue.test.ts (nine new tests), test/page/modules/mermaidPreviewEntry.test.ts unchanged.

### The comment box and Save read less of a large page: no SwRS added or reworded

Reason: CR-663. A selection is now read from its two ends instead of a numbering of the whole page, and a Save finds the threads whose blocks overlap by a sorted search instead of comparing every pair. The results are unchanged but for one difference, on a page that keeps the comment node of a MyST `% text` line: the comment box now opens when the reading of the selection does not reach that node, where the numbering, which visited every node, stopped on it.

- SwRS-MDOKFSTUDIO-REVIEW-014 (normative text untouched): a Known issue line states when the box still does not open on such a page; the difference is tested in test/page/modules/commentCompose.test.ts.
- SwRS-MDOKFSTUDIO-EDIT-059 (text untouched) and SwRS-MDOKFSTUDIO-REVIEW-014: tested equal to the full numbering at every selection point of the sample pages (test/core/mapping/rawCopyTreeEquality.test.ts), and the nodes read do not grow with the other blocks of the page (test/core/mapping/rawCopyTreeCost.test.ts).
- SwRS-MDOKFSTUDIO-REVIEW-044 (text untouched): the threads a content patch concerns are tested equal to the pair by pair comparison, and the positions compared grow with the number of threads (test/page/modules/commentPlanMemory.test.ts).

### A hostile comment thread or SVG style is read in bounded time: SwRS-MDOKFSTUDIO-DIAG-024, REVIEW-029, 031, 045 and EDIT-049 widened

Reason: CR-665. A document written to be hostile could freeze the Studio while it read review threads or a style value of an SVG picture (backtracking expressions, and the same text read again for comments that hold one another). The output of each function is the same as before.

- SwRS-MDOKFSTUDIO-DIAG-024: new scenario S5, a style value with a very long run of spaces.
- SwRS-MDOKFSTUDIO-REVIEW-029 (S4) and SwRS-MDOKFSTUDIO-REVIEW-031 (S4): rows for very long runs of spaces and of blank lines.
- SwRS-MDOKFSTUDIO-REVIEW-045: rows in S3 (many openings with one `-->`, elements with no closing line, a very long run of spaces) and in S6 (a typed message with such a line).
- SwRS-MDOKFSTUDIO-EDIT-049: new scenario S7, blank lines around thread blocks that hold one another.
- Verification: seeded comparisons with the former expressions and loops, and tests that measure the elapsed time, in test/security/svgSanitizer.test.ts, test/core/comments/, test/core/edits/findReplace.test.ts and test/core/mapping/blankRuns.test.ts.

### A MyST comment can no longer let markup into the preview: SwRS-MDOKFSTUDIO-PREVIEW-012 S8 added

Reason: CR-655. The fast HTML writer wrote a `% text` comment as `<!--` + text + `-->` with no escaping, so a text that held `-->` closed the comment and let its markup out. The attack test found the escape real: through the sanitizer, a textarea, an image and the text of the comment reached the page, and a textarea or plaintext element swallowed the paragraphs after it (in Chromium, in the web host and in the webview page); no script ran and no dialog opened. The fix is a security fix.

- SwRS-MDOKFSTUDIO-PREVIEW-012 (stable): new scenario S8, a comment text that closes the comment and holds markup is absent from the page, and the text after the comment is shown. `fastMystToHtml.ts` writes the sequences that end or open a comment with `<` and `>` as character references, as the stock MyST writer does.
- SwRS-MDOKFSTUDIO-TRUST-022 (text untouched): S1 is now also tested on documents holding hostile `%` comments, cold and warm.
- SwRS-MDOKFSTUDIO-WORK-015 (text untouched): checked, the writer change moves no line and changes no patch rule.
- Verification: test/security/mystCommentEscape.test.ts, test/page/commentEscapeInChromium.test.ts, test/host-web/commentEscapeInChromium.test.ts, and a comment document in test/core/render/fastMystToHtml.test.ts.

### The release comments on the issues it closes: SwRS-MDOKFSTUDIO-DELIV-047 added

Reason: CR-659. The "Released in" comments on the issues of a release were drafted, approved and posted by hand after each release; the owner approved the fixed text once for every release, so the release workflow posts it.

- SwRS-MDOKFSTUDIO-DELIV-047 (new, derives from StRS-MDOKFSTUDIO-DELIV-002): the `comment-issues` job of **Release VSIX** runs `scripts/release_comments.py`, which posts `Released in <version>: <release URL>` and a hidden marker once on each issue closed by a pull request of the release range; S1 to S6 cover the nominal post, the skips and a second run, a failed post, a list that cannot be read, an empty release and a tag that is not the current version.
- Verification: `test/build/test_release_comments.py` (recorded `gh` and `git` answers, nothing posted) and `test/build/test_release_comment_job.py` (the job in `release.yml`: needs `package`, no `environment:`, the only `issues: write`).

### The delivery requirements say what the okf-schema 0.20 site does: SwRS-MDOKFSTUDIO-DELIV-001, 008, 009, 011, 036 reworded, nine markers restored

Reason: CR-660. When the site switched to the okfreq chunks (okf-schema 0.20), six delivery scenarios stopped matching what the site does, three still described a trace file okfreq no longer reads, nine lost their test marker and the Verification notes of thirteen SwRS named viewer tests that were deleted. The wording follows the site; no product change, no change to `src/`.

- SwRS-MDOKFSTUDIO-DELIV-001 (proposed): the statement, the `description:` and S3 say the build stops, naming what is missing, when the chunks are missing or are not an okfreq report manifest (they said the report was not generated); S1 describes the excerpts as plain code blocks captioned with their file and line, and a Known issue names the missing line numbers and highlighted marker line; S5 is built from markers, not from a trace file; S6 is now "No marker names a path or a scenario" (declared counts kept, tested and accepted counts at 0); the S7 GIVEN is "the site built" and its THEN matches the 0.20 diagram. The clause that a marker file that cannot be read is left out with no sentence in its place is removed: okf-schema 0.20.0 keeps the caption and adds a sentence.
- SwRS-MDOKFSTUDIO-DELIV-008 S4: "rounded to the pixel" (the width is checked on every map at 1280 and 800 px); the overlap clause is a Known issue (okfreq draws the map with no overlap check; 18 cases on Linux CI), tested by no test; the legend of S2 says "path S2".
- SwRS-MDOKFSTUDIO-DELIV-009 S5: built from markers; every scenario marked missing when no marker names one.
- SwRS-MDOKFSTUDIO-DELIV-011 S2: the build stops with the manifest messages and writes no search index.
- SwRS-MDOKFSTUDIO-DELIV-036: the statement, the `description:`, S1 and S2 are built from markers; the waiver and its reason show only in the acceptance-paths coverage mode, which this project does not use.
- Markers restored: DELIV-001 S1, S3 (write.test.ts), S4, S5, S6, S7; DELIV-008 S2, S3, S4 (width on every map; the overlap clause is a known issue, no test); DELIV-009 S3, S4, S5; DELIV-010 S1; DELIV-011 S2; DELIV-014 S2, S3; DELIV-036 S1, S2. Declared gaps: none. Removed scenarios: none.
- Verification notes of DELIV-001, 007, 008, 009, 010, 011, 012, 013, 014, 016, 017, 018 and 036 name only the test files that exist and the tests that carry the markers. Tests: test/site/requirementsSite/okfreqChunks.test.ts (okfreq on scratch bundles), chunks.test.ts and siteLayout.browser.test.ts, run in the job `viewer-graph`.

### A block's line stays right after a comment change and a patch: SwRS-MDOKFSTUDIO-WORK-015 S16 widened

Reason: CR-654. The edit that brings the blocks below a comment back to their former lines was proven for a created comment, by a delta, in the web host only. The Studio in a real VS Code window, the whole content path, a deletion in place and edit mode were not played, and no defect was found in them.

- SwRS-MDOKFSTUDIO-WORK-015 (S16, second row): the input names a comment created or deleted in place, the delta and the whole content, and edit mode off and on; the outcome names the line, block and tab attributes of every element, and the blank-line blocks and insertion bars of edit mode. No code changed.
- Verification: test/integration/staleRecordAfterThreadChange.test.ts (real window, six sequences, each equal to a preview opened on the same text) and two cases added to test/host-web/commentThenEditInChromium.test.ts (the whole content, and a deletion in place).

### The start marker of a comment goes where the word the reader selected is: SwRS-MDOKFSTUDIO-REVIEW-045, 046, 049, 055, 082 and 083 changed

Reason: CR-653. A comment on the first word of a nested paragraph, item, footnote or title started at the end of the text before it, so the highlight took more than the word and the thread had no grips. The start marker now goes in the place the word's line allows (inline, after a sign, alone above the word, alone after a list or footnote mark, or around a whole block), and the start is read by one function.

- SwRS-MDOKFSTUDIO-REVIEW-045 (new S8): where a passage starts, read from the source for the highlight, the passage, the grips, the move and the check of a new comment.
- SwRS-MDOKFSTUDIO-REVIEW-046 (S1 is the catalogue, S2 the accepted costs, S7 the new places): the rows that put the start at the end of the line before, and the known limits of a start at the first character of a line, are replaced; the footnote cost is stated as a plain reader's link reference definition.
- SwRS-MDOKFSTUDIO-REVIEW-055 (title, description, S1, S2): the repair on save covers every old form, not only the heading; it never runs on open.
- SwRS-MDOKFSTUDIO-REVIEW-049, 082 (sentences made false by the new places corrected) and 083 (S5 new): a start edge moved to the first character of a block, a word of a container's title included, is accepted and keeps both grips.
- Verification: a permanent matrix of 56 cases (placementMatrix, JS and Python: Studio, markdown-it, marked, mystmd, markdown-it-py, MyST-Parser, Sphinx), the catalogue and move tests, and Chromium rows with a real selection.

## 2026-12-21

### `just check` refuses a detect-secrets finding before the push: SwRS-MDOKFSTUDIO-DELIV-046 added

Reason: CR-657. A test that pinned a hex digest turned the `security` job red after the push in four changes of batch 15, because `just check` ran no detect-secrets.

- SwRS-MDOKFSTUDIO-DELIV-046 (new, derives from StRS-MDOKFSTUDIO-TRUST-006): the step `check-secrets` of `just check` runs detect-secrets on the tracked files of the working tree and on the untracked files that git does not ignore, and fails with the `BLOCKING detect-secrets` line on a finding that `.secrets.baseline` does not allow; S1 to S4 cover the pass, the refusal, the allowed finding and the stale allowance.
- Verification: `test/build/test_security_scan_summary.py` (the working-tree mode of the summary) and `test/build/test_check_runner.py` (placement in `check`, exclusion pattern, absence from the static CI jobs); red cases in a tracked and in an untracked file.

### GFM gaps leftovers: Strikethrough on glued tildes, the container limit and Ctrl+E in a cell

Reason: CR-656. Owner answers of 2026-12-18 ("Paires : 5~~10~~20", "Garder, déclarer") and 2026-12-21 ("a press always strikes"), and the spec-critic points of CR-639.

- SwRS-MDOKFSTUDIO-EDIT-129 (S4 rows added): the Strikethrough button turns two single tildes around the text, at least one of them glued between two letters or digits (`5~10~20`, `~x~y`, `a~x~ b`), into pairs, so the text is struck; the second press removes the pair as usual.
- SwRS-MDOKFSTUDIO-GFM-014 (S3 rows added, criteria and verification note rewritten): a tilde glued on one side of a pair (`~x~y`, `a~x~ b`, `x~y~`) stays literal; `~x~ b` still strikes (critic c, met by the renderer, now tested).
- SwRS-MDOKFSTUDIO-PREVIEW-012 (S7 rows added, limit note replaced): the nine tags inside a removed container written in a sentence or cut by a blank line are shown as text, with the svg blank-line outcome (owner answer 3).
- SwRS-MDOKFSTUDIO-TABLE-012 (verification note): the Inline code row has a real-window scenario (critic b); macOS is proven by simulation only.
- Met, nothing changed: owner answer 1 (digit after the `@`, in GFM-013, code and tests; the CFM page row now has `ana@163.com` and `x@1password.com`, version stays 0.1), critic a (`BLOCKED_HTML_TABLE_TAGS`, GFM-017) and critic d (TABLE-012 S3 title).
- Verification: test/page/modules/toggleStrikethrough.test.ts, test/core/render/strikethrough.test.ts, test/core/render/disallowedHtml.test.ts and the scenario table-cell-inline-code.

### The highlight follows the pointer at every move of a grip drag: SwRS-MDOKFSTUDIO-REVIEW-082 S9 added

Reason: CR-651. The grip of a comment on text, appended outside the block, was under the pointer, so each move read it as a pointer outside the block and the highlight jumped to the end of the block (end grip) or shrank to one character (start grip), and back.

- SwRS-MDOKFSTUDIO-REVIEW-082 (stable): new scenario S9, the highlight follows the pointer at every move of a drag, first and later drags, in a paragraph, a list item, a table cell and a nested admonition. The grips take no pointer event while a drag runs.
- SwRS-MDOKFSTUDIO-REVIEW-061 (text untouched): its S2 already says the highlight follows the pointer; a new test protects the code block, which never jumped.
- Verification: a Chromium page test moves a grip 1 pixel at a time and reads the highlight after each move.

### A new comment never breaks the thread written before it

Reason: CR-652. Two comments in a row could leave the first thread unreadable, because a start marker was written at the end of the line of a thread block.

- SwRS-MDOKFSTUDIO-REVIEW-046 (S1 row added, new S10): a start marker never goes on the line of a thread block, and every other thread is preserved on every placement path.
- SwRS-MDOKFSTUDIO-REVIEW-045 (new S7): a block that shares its line with comment markers, in a top-level node holding only comments, is read as valid; the refusals of S5 stay.
- SwRS-MDOKFSTUDIO-REVIEW-048 (new S7): deleting threads, in any order, gives back the document written before them, with no extra blank line, for new and damaged documents.
- Verification: test/core/comments/consecutiveThreads.test.ts (LF and CRLF), plus session tests of the actions and of a save on a damaged document.

### Copilot release candidates stay in one release PR

- SwRS-MDOKFSTUDIO-DELIV-003: the catalog uses a protected plugin tag, including packaging revisions, rather than a commit SHA.
- SwRS-MDOKFSTUDIO-DELIV-042: preparation publishes an immutable candidate before the release PR is merged; S4 covers manual or explicitly authorized automatic fast-forward promotion, the same-PR pin, audit and release checks.
- Verification: isolated Git tests cover candidate and promotion boundaries; an isolated Copilot CLI installation updated from the 1.18.0 tag to a local 1.18.0.1 fixture without changing plugin version.

### The Copilot marketplace pins the published canvas build

- SwRS-MDOKFSTUDIO-DELIV-003: the Copilot catalog names the published commit rather than the source root, while the repository retains one source tree for each skill.
- SwRS-MDOKFSTUDIO-DELIV-004: a catalog entry without an explicit version remains unversioned on a release bump, so it cannot claim a newer version than its pinned build.
- SwRS-MDOKFSTUDIO-DELIV-042: after a successful release the plugin is published and a draft PR proposes its verified commit; S4 covers idempotency, stale releases, provenance and denied PR creation.
- Verification: focused manifest and release-version tests passed; the published commit was installed and a same-version installation updated in isolated Copilot CLI profiles.

## 2026-12-19

### The host waits 30 seconds for the page's thread update: SwRS-MDOKFSTUDIO-REVIEW-076 S6 changed, S13 added

Reason: CR-649. On a 2 MB document the page needs 1.6 to 2.0 s to apply a thread update, and the host fell back to a render after 2 s, which reloaded the page.

- SwRS-MDOKFSTUDIO-REVIEW-076 (proposed): the statement, the description and S6 say the host renders the current text when the page has not confirmed 30 seconds after the update was posted (was 2 seconds); new scenario S13 (the page confirms 3 seconds after the post: no render, no fallback). The verification criteria count S13 with the cases that do not render.
- SwRS-MDOKFSTUDIO-EDIT-059 and SwRS-MDOKFSTUDIO-REVIEW-044 (text untouched): the numbering of the raw copy tests each element for chrome once, and a plan reads the blocks once; same output, new cost tests (EDIT-059 gets its test file in the list).
- Known issues: none added, none removed. Tests: added for S13, for the numbering cost and for the plan's reads; they fail on the code of `origin/main`.

### A comment action no longer moves the preview: SwRS-MDOKFSTUDIO-REVIEW-048 S6 added

Reason: CR-648. With the source editor beside the preview and scroll sync on, a reply, resolve, reopen, delete or the first action on a comments-file thread made the editor scroll to the written lines and the preview followed it, so the highlight and its popover left the viewport.

- SwRS-MDOKFSTUDIO-REVIEW-048 (proposed): the statement and the description add that the preview does not follow the editor's scroll caused by the write, from its start until 750 ms after it settled; new scenario S6. `tested_in_files` adds `test/session/commentScrollGuard.requirements.test.ts`. The scenario is carried by REVIEW-048 and not by SwRS-MDOKFSTUDIO-EDIT-132, whose StRS is about the block editor.
- Known issues: none added, none removed. Tests: added for S6; they fail on the code of `origin/main`.

## 2026-12-18

### Image-frame comments save in the web host: SwRS-MDOKFSTUDIO-EMBED-026 added

Reason: CR-645. In the embedded Studio and the Copilot canvas, the page shows the application's image address, but the session knows only the placeholder of each file, so every create and every retarget of a comment on frames answered "The document changed meanwhile".

- SwRS-MDOKFSTUDIO-EMBED-026 (proposed): the web host gives the session the placeholder address of the picture's file, with the suffix kept, for a create or a retarget of an image target; S1 (create), S2 (retarget, fresh address included), S3 (an address the panel did not give is forwarded as written, the frame's object is never modified). `implemented_in_files`: `src/host-web/webPanel.ts`; `tested_in_files`: `test/host-web/webPanel.test.ts`, `test/host-web/webStudio.test.ts`.
- SwRS-MDOKFSTUDIO-EMBED-001 (text untouched), SwRS-MDOKFSTUDIO-REVIEW-069 and -075 (unchanged): the behaviour they state is restored in the web host.
- Known issues: none added, none removed. Tests: added for each scenario; they fail on the code of `origin/main`.

### The Copilot plugin build is published on an append-only branch: SwRS-MDOKFSTUDIO-DELIV-042 S3 added; no SwRS added

Reason: CR-644. The Copilot canvas needed a source build before it could be used; the marketplace now has a way to serve a prebuilt plugin without the 32 MB build entering `main`.

- SwRS-MDOKFSTUDIO-DELIV-042: the statement and the description add the publication of a release's plugin on an append-only branch outside the history of the default branch; new scenario S3 (orphan first commit, child commits after it, tree equal to the plugin folder, the tag `copilot-plugin-vX.Y.Z`, a dry run that changes nothing, the same tree twice changes nothing, a tag already published with another tree, a version mismatch, a missing runtime file or a Git LFS pointer refused). `implemented_in_files` adds `scripts/copilot-plugin-publish.mjs`; `tested_in_files` adds `test/build/test_copilot_plugin_publish.py` and `test/build/test_release_copilot_plugin_job.py`.
- StRS-MDOKFSTUDIO-DELIV-005 (proposed, not approved): the rationale says the canvas is installed from the marketplace ready to open, without a build; the wording "discovers it directly from the repository" is corrected.
- The marketplace catalog still names the repository root in this change: switching it to the `copilot-plugin` branch follows the first publication, so a marketplace install does not carry the canvas build until then.
- Known issues: none added, none removed. Tests: added for each rule above; they fail on the code of `origin/main`, which has no publication script.

### StRS-MDOKFSTUDIO-GFM-003: the tilde option line follows SwRS-MDOKFSTUDIO-GFM-014; no SwRS changed

Reason: the option line of Path S1 step 2 disagreed with SwRS-MDOKFSTUDIO-GFM-014: `~x~` strikes and a single tilde between two letters or digits (`5~10`) stays text. The earlier entry of this date left the line waiting for the owner.

- Approved requirement changed: StRS-MDOKFSTUDIO-GFM-003. The owner agreed on 2026-12-18 ("Oui, approuvé", "Ok pour le 003"), recorded in the change specification. Option line, before: "Option SwRS-MDOKFSTUDIO-GFM-014 (boundary): a single tilde pair and tildes in code stay literal"; after: "Option SwRS-MDOKFSTUDIO-GFM-014 (boundary): three or more tildes, a single tilde between letters or digits, and tildes in code stay literal". `approved_by` unchanged, `approved_at` now `2026-12-18T15:11:00+01:00`, `verified` regenerated.
- Known limit, named and not fixed here: a real e-mail address whose part after the `@` starts with a digit (`ana@163.com`) is no longer linked, by the rule of SwRS-MDOKFSTUDIO-GFM-013.
- No SwRS, code or test change. Known issues: none added, none removed.

### The requirements site is written from okf-schema 0.20 chunks: markers of the delivery SwRS 001 to 036 move to the new wrapper; no requirement text changed

Reason: CR-642 replaces the home-made requirements viewer (`test/site/requirementsViewer/`) by the HTML chunks of `okfreq generate-report --html-chunks` in the frame of the site (`test/site/requirementsSite/`).

- SwRS-MDOKFSTUDIO-DELIV-001, 007, 008, 009, 010, 011, 012, 013, 014, 016, 017, 018 and 036: their `@implements_req` and `@tests_req` markers moved with the code, from the deleted viewer to the wrapper (`manifest.ts`, `frame.ts`, `write.ts`, `theme.ts`, `cards.ts`), its tests, `test/site/siteLayout.browser.test.ts`, `siteTheme.test.ts` and `siteLinks.test.ts`; `implemented_in_files` and `tested_in_files` regenerated. No requirement text, scenario or status changed.
- Not held by the new site, to decide by the owner: DELIV-001 S1 (the real example is a plain block, with no colour, numbered gutter or highlighted band) and S3 and DELIV-011 S2 (a missing or refused chunks folder now stops the site build instead of building a home that says the report was not generated); DELIV-014 S3 (a diagram that cannot be drawn stops the chunks run with okfreq's message); DELIV-036 S2 (okfreq draws no "waived" badge; no StRS carries `acceptance_exemption` today). DELIV-008 S4 differs: okfreq's map keeps a `min-width`, so at 800 px it is 84.97 % of its natural width, not 85 %, and the overlap of text boxes is okfreq's own; the width test carries the `@tests_req` for S4 again, and the overlap clause is a Known issue, tested by no test.
- Metadata only: the frontmatter field `superseded_by` of SwRS-MDOKFSTUDIO-GFM-004 and GFM-012 is now one path (`/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-076.md` and `-077.md`) and `base.schema.yaml` declares it with `x-okf-link` and a new array `replaced_by`, as okf-schema 0.20 validates.
- `requirements/config.yml`: each of the 13 scopes has a `title` and a `description` (the chunks print them), and `delivery` is `apart`.
- Known issues: none added, none removed. Tests: the wrapper's unit tests, the tests on the real chunks and `test/site/siteLayout.browser.test.ts`.

### GFM gaps follow-up: version numbers after the @, glued single tilde, nine tags in removed containers: SwRS-MDOKFSTUDIO-GFM-013, GFM-014, GFM-017, GFM-020, PREVIEW-012 and TABLE-012 changed; no SwRS added

Reason: the answers of the owner on CR-639 (1: an address whose part after the `@` starts with a digit is text; 2: a single tilde between two letters or digits does not strike) and the findings of the critic round on the first GFM gap change.

- SwRS-MDOKFSTUDIO-GFM-013 S4, S9: new rows for `react@19.0.0-rc`, `pkg@1.x`, `ana@163.com`, the bare `mailto:` and `xmpp:` forms with a digit after the `@`, `pkg@v2.x` (a link) and the explicit links that stay; the 1 s scan test adds `a@1`. This is stricter than GitHub, which links `react@19.0.0-rc` and `pkg@1.x`; the CFM page, the changelog and the writing skill say so.
- SwRS-MDOKFSTUDIO-GFM-014: normative statement and description add the glued single tilde; S3 gets the rows `5~10 and 20~30`, `a~b~c`, `(~x~)` and `a~~b~~c`. The cell editor, the copy as Markdown and the Strikethrough button follow the same rule (`src/core/syntax/gluedTilde.ts`, one function for the page and the editor).
- SwRS-MDOKFSTUDIO-PREVIEW-012 S7, SwRS-MDOKFSTUDIO-GFM-017 S5: rows for one of the nine tags inside a removed raw block, inside an SVG picture, inside a removed element of a table cell and directly in a raw table. Tests only: the behaviour was already in the code.
- SwRS-MDOKFSTUDIO-GFM-020: new scenario S3 (a table inside a disallowed tag does not shift the alignment of the tables after it). Test only.
- SwRS-MDOKFSTUDIO-TABLE-012 S3: a row for Cmd+E and Ctrl+E in a cell; the scenario is renamed "Cmd or Ctrl with B, I, K or E". Test only.
- Not changed: StRS-MDOKFSTUDIO-GFM-003 is approved and the owner has not agreed to a change; its option line "Option SwRS-MDOKFSTUDIO-GFM-014 (boundary): a single tilde pair and tildes in code stay literal" now disagrees with SwRS-MDOKFSTUDIO-GFM-014 and waits for the owner.
- Known issues: none added, none removed. Tests: added for each row above; the new behaviour tests fail on the code of `origin/main`.

### A thread on a whole code block is highlighted, not orphaned: SwRS-MDOKFSTUDIO-REVIEW-047 S7 added; no SwRS added

Reason: a thread whose two markers surround a whole code block (CFM example 20) was orphaned, because the planner looked for `data-line` on the `pre` while the renderer puts it on the `code` inside; the old unit test used a bare `pre` and hid it.

- SwRS-MDOKFSTUDIO-REVIEW-047: S3 narrowed to a diagram or a math block (the comment badge on the block); new S7 (a whole code block: outline on the `pre`, comment badge below it, popover on a click, the thread whose start marker comes first owns the frame, a later one gets a badge only); the Verification notes and the relation to SwRS-MDOKFSTUDIO-REVIEW-059 follow.
- SwRS-MDOKFSTUDIO-REVIEW-060: S3 extended (a code-target thread whose rank is gone gets a badge beside the first code block between its markers).
- SwRS-MDOKFSTUDIO-REVIEW-010: S1 row for a whole code block; new S8 (a drag selection in the code of an open thread keeps the popover open and offers Set target).
- SwRS-MDOKFSTUDIO-REVIEW-027: S7 row for the code block outline (hidden with the other highlights).
- CFM 0.1 (no tag contains the version, edited in place): example 20 now states the highlighted block and its badge.
- Known issues: none added, none removed. Tests: Chromium and unit tests added in `commentHighlightBlocksInChromium`, `commentDocumentThreads`, `widthVerdictsInChromium` and `htmlExport`; the `hostBridgeInChromium` reload wait is fixed (it waited on the wrong storage key).

### Moving the two edges of a comment on text: SwRS-MDOKFSTUDIO-REVIEW-082 and REVIEW-083 added (proposed)

Reason: CR-629 lets the reviewer drag the start or the end of a thread written on text; only code and picture targets could be moved before.

- SwRS-MDOKFSTUDIO-REVIEW-082 (the grips of the highlight of a thread on text and the single message on release) and SwRS-MDOKFSTUDIO-REVIEW-083 (the host moves the two markers in one undo step, leaves the thread block, and refuses a passage it cannot place). Both derive from StRS-MDOKFSTUDIO-REVIEW-002.
- Changed: SwRS-MDOKFSTUDIO-REVIEW-063 (the retarget message also takes a text target), -064 (its rule and its refusal row hold for a retarget that names a code target), -076 (the move of the edges is applied without a render), -048 (a retarget of a text thread moves its two markers). Read again and corrected: -018 (a dragged edge waits for the host), -038 (a grip of a text thread is no press outside), -046 (placement), -050 (no text grip with the comments off), -061 (grips of code targets), SwRS-MDOKFSTUDIO-EMBED-021 (a read-only page shows no text grip); -062 and -038 already said what the change needs.
- REVIEW-082 declares scenarios S1 to S8 and REVIEW-083 S1 to S4, each tested; their page, session, core, real-input and visual tests carry `@tests_req`.
- Known issues: none.

### Copilot App Studio canvas requirements added under delivery

- Added `StRS-MDOKFSTUDIO-DELIV-005` (opening a workspace Markdown document directly in the
  Copilot App canvas), `StRS-MDOKFSTUDIO-DELIV-006` (guarded on-disk saves, external workspace
  refresh and conflict draft retention) and `StRS-MDOKFSTUDIO-DELIV-007` (opt-in annotation
  notifications and attributed same-thread Copilot replies), with derived
  `SwRS-MDOKFSTUDIO-DELIV-042` to `SwRS-MDOKFSTUDIO-DELIV-045`, allocated with `okfreq new` in
  lifecycle `proposed`. No approved requirement changed.
- `SwRS-MDOKFSTUDIO-DELIV-042` covers Copilot plugin packaging and VSIX exclusion.
  `SwRS-MDOKFSTUDIO-DELIV-043` covers direct editable open with bounded workspace access, loopback
  `frame?id=<uuid>` preview isolation (required for WKWebView / sandboxed webviews), light/dark
  theme sync, binary media asset resolution, workspace confinement and startup failure diagnostics.
  `SwRS-MDOKFSTUDIO-DELIV-044` covers revision-checked saves, `.studio-recovery/` backups, external
  Markdown/diagram refresh and conflict draft retention. `SwRS-MDOKFSTUDIO-DELIV-045` covers
  default-off identifier-only notifications for any saved comment, persisted anti-replay admission
  and idempotent attributed `reply` actions.
- Updated `ACCEPTANCE_OUTSIDE_VSCODE` in `scripts/check-marker-companions.mjs`,
  `requirements/guidelines/project.guidelines.md` and `docs/how-we-test.md` so
  `StRS-MDOKFSTUDIO-DELIV-005..007` take `@accepts_req` on `test/embed/copilotCanvas.test.ts`
  (Chromium; the WebKit cases run only where WebKit is installed). Not yet verified in a live Copilot App; unit and Chromium browser tests only.

## 2026-12-17

### The table tints and the dark code background move to preview; seventeen StRS approvals recorded

Reason: the `gfm` scope holds how GitHub Flavored Markdown renders, no Studio style and no display setting; the owner decided on 2026-12-16 that the table tints and the Dark+ code background setting belong to `preview`.

- Moved by `okfreq new` and `okfreq supersede` (a scope change gets a new id): SwRS-MDOKFSTUDIO-GFM-004 (the table tints) to SwRS-MDOKFSTUDIO-PREVIEW-076, SwRS-MDOKFSTUDIO-GFM-012 (the Dark+ background setting) to SwRS-MDOKFSTUDIO-PREVIEW-077. Title, text, scenarios and body are unchanged; the two old files stay in `gfm` as superseded, without `scenarios:`.
- Markers: every `@implements_req` and `@tests_req` of the two old ids names the new one with the same scenario (comment lines only). Citations of SwRS-MDOKFSTUDIO-GFM-012 in SwRS-MDOKFSTUDIO-GFM-001, GFM-007, GFM-008, MYST-002 and PREVIEW-015 now cite SwRS-MDOKFSTUDIO-PREVIEW-077.
- Left in `gfm` for a later decision: SwRS-MDOKFSTUDIO-GFM-001 (typesetting) and SwRS-MDOKFSTUDIO-GFM-008 (code block box and font scale) also describe the Studio's own look.
- Approvals recorded (`approved_by` the owner, `approved_at` set, `verified` regenerated): StRS-MDOKFSTUDIO-MDEXT-001 as it reads after PR 715 (legacy bold alert markers, coloured spans, no checkboxes), the owner's "ok" of 2026-12-16, stamped `2026-12-16T17:40:40+01:00`, the time the request was committed to the planning surface because the owner's "ok" has no recorded time; StRS-MDOKFSTUDIO-EDIT-003, EDIT-006, EDIT-009, EDIT-015, REVIEW-001, REVIEW-002, REVIEW-004 and REVIEW-005, the owner's "Oui, approuvées" of 2026-12-17; StRS-MDOKFSTUDIO-GFM-003, DIAG-001, DIAG-002, PREVIEW-001, PREVIEW-004, PREVIEW-005, TABLE-001 and TRUST-007, reworded in form only by PRs 715 and 717, approved by the owner on 2026-12-17. The sixteen of 2026-12-17 carry one stamp, `2026-12-17T22:30:00+01:00`, the time of the change.
- `requirements/id-mapping-2026-12.md`: the first two open points (the two SwRS in `gfm`, the re-approval of StRS-MDOKFSTUDIO-MDEXT-001) are marked resolved, their sentences kept; the SwRS-CORE-090 point stays.
- The `preview` row of the scope table of `requirements/guidelines/project.guidelines.md` and the `preview` sentence of `test/site/requirementsViewer/scopes.ts` name the Studio's own styling of the content, the tints of a table as the example.
- Known issues: none added, none removed. Tests: none added; markers moved (comment lines only).

### Bare addresses: the 1 s bound covers the address scan, not the whole render: SwRS-MDOKFSTUDIO-GFM-013 S7 reworded; no SwRS added

Reason: the whole render of 100 000 characters of a, @ or a@ takes 0.5 to 2.7 s because of the slower MyST citation rule, which this change does not touch; the address scan alone takes 1 to 9 ms.

- S7: the 100 000-character URL still renders in under 1 s; for a, @ and a@ the 1 s bound now covers the address scan (`bareAddresses.ts`), not the whole render. The Verification notes and criteria follow; the test already measured the scan alone and keeps its 1000 ms bound.

### The page touches only the blocks an edit changed: SwRS-MDOKFSTUDIO-WORK-015 S17, SwRS-MDOKFSTUDIO-REVIEW-044 S6; no SwRS added

Reason: after an edit the page ran each of its features on the whole document and planned every comment thread again, so a one-word edit cost the page more in a longer document.

- SwRS-MDOKFSTUDIO-WORK-015: S17 (the page touches only the blocks an edit changed: four counters equal within 10 % at 250 and 1,000 blocks, tab and chip state by position equal to a whole-content patch); a Known issue names the limits (an edit in a block with an incoming-change mark, a line added or removed, and a blank-line block among the changed blocks).
- SwRS-MDOKFSTUDIO-REVIEW-044: S6 (a content patch plans only the threads it concerns, in both passes); the Known issues are corrected: the first (each update searches the text of every thread) is replaced by the two limits that remain, the second (a content patch places every thread again) says what a patch of blocks keeps.
- Markers moved with the code; SwRS-MDOKFSTUDIO-REVIEW-009, REVIEW-046, REVIEW-047 and MDEXT-005 (S4) were read and need no change: their scenarios hold after a patch of blocks.

### Home page example in coloured code and a three-row diagram: SwRS-MDOKFSTUDIO-DELIV-001 S1, S3 and S7 reworded; no SwRS added

Reason: the example of the site Requirements home showed a requirement whose marker excerpts were plain text, the code excerpt could come from a file where the marker sits far from the code, the test marker never matched (it ends with its scenario), and an unreadable file produced a sentence instead of a clean page. The diagram drew its boxes at uneven heights.

- S1: the example shows the statement and a scenario of one real requirement (the radio choice list, SwRS-MDOKFSTUDIO-MDEXT-005) with the marker comment of its code and of its test, in coloured code with the file's line numbers and the marker line highlighted; a marker that names a scenario counts.
- S3: an excerpt whose file cannot be read, or holds no marker of the requirement, is left out with its caption; no sentence stands in its place and the statement and the scenario stay. The intent of the old assertion "could not be read" changed accordingly.
- S7: the diagram has three labelled rows (Requirements, Code, Tests), the boxes of a row sharing the same top, and no arrow crossing a box, a label or another arrow.
- Tests and Verification notes of DELIV-001 updated; the browser test checks the band, the gutter and the colour of the excerpts at 1128 px and 600 px.

### GFM gaps closed: addresses, strikethrough, disallowed HTML shown as text, Heading 6, Inline code, list buttons and alert icons (CR-635)

Reason: GitHub Flavored Markdown links e-mail and `xmpp:` addresses, strikes one or two matching tildes and shows nine disallowed HTML tags as text; the Studio did none of it, and `www.` opened as `https://`.

- SwRS-MDOKFSTUDIO-GFM-013: title and text name e-mail, `mailto:` and `xmpp:` addresses; `www.` opens as `http://`; scenarios S8 (the new links) and S9 (comments never land inside an address) added; the refusals and the time limit extended.
- SwRS-MDOKFSTUDIO-GFM-014: one or two matching tildes strike, three or more never; title and text corrected; scenario S3 added.
- SwRS-MDOKFSTUDIO-GFM-017 and SwRS-MDOKFSTUDIO-PREVIEW-012: the nine tags (title, textarea, style, xmp, iframe, noembed, noframes, script, plaintext) are shown as text, also in a raw HTML table; the other refused elements are still dropped.
- SwRS-MDOKFSTUDIO-PREVIEW-056, SwRS-MDOKFSTUDIO-PREVIEW-053, SwRS-MDOKFSTUDIO-TRUST-010 and StRS-MDOKFSTUDIO-PREVIEW-016: `xmpp` joins http, https and mailto.
- StRS-MDOKFSTUDIO-GFM-003 (approved, the owner agreed to the change): text, rationale and diagram follow the new meaning.
- Deviations: 491, 493, 622 to 624, 630 and 633 closed; 657 stays, for another reason (an unclosed strong or em ends with its paragraph); the conformance note of the guidelines names the two left.
- Markers: new `@implements_req` and `@tests_req` on the files named in the frontmatter of these requirements.
- Palette, round 2: SwRS-MDOKFSTUDIO-EDIT-081 (Heading 6, options 0 to 6), SwRS-MDOKFSTUDIO-EDIT-129 (Inline code, new scenario S10), SwRS-MDOKFSTUDIO-EDIT-088 (Cmd or Ctrl with E, the title and the real-window note follow), SwRS-MDOKFSTUDIO-EDIT-130 (Bulleted list and Numbered list are buttons, with no shortcut; S3 reworded from "No palette button", the intent of the old assertion changed because the lists now have buttons), SwRS-MDOKFSTUDIO-EDIT-116 (scenarios S7 alert icons, S8 Inline code and Heading 6; Heading 1 to 6), SwRS-MDOKFSTUDIO-EDIT-072 (button lists and count 41), SwRS-MDOKFSTUDIO-EDIT-121 and SwRS-MDOKFSTUDIO-TABLE-012 (Inline code in the cell menu), SwRS-MDOKFSTUDIO-TRUST-009 (the nine tags shown as text).
- Tests: assertions of paletteActions, editActions, slashMenu and runtimeEditPalette updated for the three new buttons and Heading 6; the new file `test/page/modules/inlineCodeAction.test.ts` carries the new scenarios.

### GFM spec examples as evidence for the gfm requirements; no SwRS added

Reason: the `gfm` scope said the parser was presumed conformant; no test compared it with the GFM spec. Representative examples of the five extension sections of the GFM spec 0.29-gfm now run as evidence, and the guidelines and the requirements site say "checked against representative examples of the GFM spec, known deviations listed".

- Examples (`test/core/render/gfm-spec-examples/examples.json`, written for the project, citing the spec example each follows): 6 for tables, 3 for strikethrough, 6 for extended autolinks, 2 for task list items, 1 for tagfilter; 18 in all, rendered and compared by structure by `test/core/render/gfmSpecExamples.test.ts`.
- Deviations (`deviations.json`, the only source): 10 examples differ. Specified by an existing scenario: a single-tilde pair stays literal (SwRS-MDOKFSTUDIO-GFM-014 S2); a `www.` link opens as `https://` (SwRS-MDOKFSTUDIO-GFM-013 S1); a bare e-mail address is not linked (SwRS-MDOKFSTUDIO-GFM-013 S3); `mailto:` and `xmpp:` are not linked (SwRS-MDOKFSTUDIO-GFM-013 S4). No requirement: a triple-tilde run strikes; the content of a task list item is wrapped in a paragraph; the sanitizer removes the disallowed tags of the tagfilter example instead of escaping them.
- Markers: `@tests_req` on SwRS-MDOKFSTUDIO-GFM-013 (S1 to S4), GFM-014 (S1, S2), GFM-016 (S1) and GFM-020 (S1, S2); the Verification notes of these four name the test. No SwRS and no scenario added; examples that exercise no existing scenario carry no marker.
- Guidelines: the GFM conformance note and the `gfm` row of the Scopes table of `requirements/guidelines/project.guidelines.md`, and the `gfm` sentence of the site scope map, changed from "presumed conformant"; the `gfm` area page links to the list.

### An edit costs the host only what it changes: delta first, record by parts, record after a comment

Reason: a one-word edit in a document rendered by chunks made the host parse and build whole pages, and a comment action left its record of the page outdated, so the next edit after a comment loaded the page or posted the whole content. The requirements now say what the code does: the delta is planned first from the chunks and the keys of the shells, the record keeps the parts of the page, the record follows a comment action with no render, and the page brings its own records of the blocks to the new state after a comment.

- SwRS-MDOKFSTUDIO-WORK-015: scenarios S15 (the delta is planned first, the counters of page parses, full plans and whole page texts, the characters posted) and S16 (an edit right after a comment, the page equal to a loaded page, the kept chunk a comment changed); verification note (a) rewritten for the record by parts; a Known issue (the cuts of the chunks in a long stretch without headings).
- SwRS-MDOKFSTUDIO-WORK-016: S2 holds the nonce and script checks of every part of the content and the size bound at exactly 20 MiB and one character more, both now tested (the note that the size bound was untested is gone); S7 says a page created again after a comment loads the record that holds the comment.
- SwRS-MDOKFSTUDIO-REVIEW-076: S10 (the record follows the action), S11 (a page created again or a setting changed after an action shows the comment) and S12 (the record that cannot follow stays outdated); S7 says the next edit is planned against the record.
- SwRS-MDOKFSTUDIO-REVIEW-005: S1 holds the baseline of a document rendered by chunks, taken from the parts of the render.
- SwRS-MDOKFSTUDIO-FM-002: S6 (the refresh replaces the table in the record with no page parse).
- SwRS-MDOKFSTUDIO-TRUST-022: a criterion for the page kept as parts.
- Read against the new code, no change needed: SwRS-MDOKFSTUDIO-WORK-020, REVIEW-043, REVIEW-044, TABLE-027.
- Markers: `@implements_req` on `pageParts.ts`, `recordAfterThreadChange.ts` and `contentMorphThreadChange.ts` (WORK-015) and on `threadHtmlLocate.ts` (REVIEW-076); the new tests carry `@tests_req` with the new scenarios.
- Known issues: one added (WORK-015), none removed.
- Tests: `test/host/editCostCounters.test.ts`, `test/host/commentEditCost.test.ts`, `test/host/contentPatchDelta.test.ts`, `test/core/preview/pageParts.test.ts`, `test/core/security/incrementalSanitize.test.ts`, `test/session/threadChangeRecord.test.ts`, `test/session/baselineDiff.test.ts`, `test/host-web/commentThenEditInChromium.test.ts`.

### Rewrite of the requirement texts, part 4: workspace, embed, delivery; the wording rules block

Reason: the scopes `workspace`, `embed` and `delivery` now read as the guidelines say, like the ten scopes of parts 1 to 3: one short third-person title, one EARS sentence with one SHALL and the subject "Markdown OKF Studio", no message name, setting key, attribute, pixel or millisecond value in a title or a statement, a third-person user need, and the cases as typed scenarios, the details in the Verification notes. The behaviour is unchanged. With the last scopes done, the two rules every text now meets, one SHALL and at most 60 words, block.

- Scopes reworded: StRS and SwRS of `workspace` (10 StRS, 55 SwRS), `embed` (1 StRS, 24 SwRS) and `delivery` (3 StRS, 34 SwRS), plus the new SwRS below. The descriptions of SwRS-MDOKFSTUDIO-EDIT-020 and EDIT-138 (`editing`) were shortened to 60 words or less, the detail went to their Verification notes.
- Splits (new ids by `okfreq new`, `proposed`, `relates_to` both ways; the original keeps its id, its main behaviour and the ids of its scenarios, with gaps), 10 new SwRS:
  - SwRS-MDOKFSTUDIO-WORK-001: S4 and S5 became SwRS-MDOKFSTUDIO-WORK-056 S1 and S2 (the Studio declares support for the Agents window; declarative, exempt from `@implements_req`).
  - SwRS-MDOKFSTUDIO-WORK-004: S2 became SwRS-MDOKFSTUDIO-WORK-057 S1 (a render superseded by a newer edit is stopped).
  - SwRS-MDOKFSTUDIO-WORK-009: S3 and S4 became SwRS-MDOKFSTUDIO-WORK-058 S1 and S2 (the newest restored panel follows the editor).
  - SwRS-MDOKFSTUDIO-WORK-010: S5 became SwRS-MDOKFSTUDIO-WORK-059 S1 (previews share one render).
  - SwRS-MDOKFSTUDIO-WORK-021: S5 and S6 became SwRS-MDOKFSTUDIO-WORK-060 S1 and S2 (the reading state of recent documents is restored).
  - SwRS-MDOKFSTUDIO-WORK-026: S5 became SwRS-MDOKFSTUDIO-WORK-061 S1 (an unset setting reads as its default).
  - SwRS-MDOKFSTUDIO-WORK-029: S4 and S5 became SwRS-MDOKFSTUDIO-WORK-062 S1 and S2 (the E key switches to edit mode).
  - SwRS-MDOKFSTUDIO-EMBED-020: S4 became SwRS-MDOKFSTUDIO-EMBED-025 S1 (the build fails on an unlisted string evaluation).
  - SwRS-MDOKFSTUDIO-DELIV-005: S7 to S9 and S11 to S14 became SwRS-MDOKFSTUDIO-DELIV-035 S1 to S7 (the heavy CI jobs run in shards and parts).
  - SwRS-MDOKFSTUDIO-DELIV-007: S3 and S4 became SwRS-MDOKFSTUDIO-DELIV-036 S1 and S2 (the site viewer lists the paths of a use case with their tests).
  - The other candidates stayed one behaviour each, with the reason in the pull request.
- Added: SwRS-MDOKFSTUDIO-DELIV-037 (the requirements lint refuses a statement of the wrong form), derived from StRS-MDOKFSTUDIO-DELIV-002, with 7 scenarios. SwRS-MDOKFSTUDIO-DELIV-030 got scenario ids S1 to S4.
- Markers: the `@tests_req` lines of every moved scenario now name the new id and fragment; `@implements_req` of `src/session/sharedRenders.ts`, `src/core/state/boundedState.ts`, `src/page/bootContext.ts`, `src/page/features/editMode.ts`, `scripts/e2e-campaign.mjs` and its sibling scripts moved to the new ids, and `src/core/render/renderPipeline.ts`, `src/host-vscode/activation.ts` and `scripts/embed-package.mjs` got the marker of their new part. `scripts/marker-baseline.json` did not grow.
- Wording rules: `scripts/check_requirement_wording.py` takes `--exceptions PATH` (default `scripts/requirement-wording-exceptions.txt`, which has no entry) and the `requirements-lint` recipe runs it with `--strict`: `one-shall` and `description-length` block, `implementation-detail`, `title-length` and `title-imperative` warn. `docs/how-we-test.md` and the "Statement" section of `requirements/guidelines/project.guidelines.md` say so.
- Approved StRS reworded, form only, same meaning: the titles, descriptions and user needs of the StRS of the three scopes follow the guideline; none changed in meaning.
- Meaning corrected, to what the code does: see the pull request list.
- Known issues: none added, none removed.
- Evidence: `scripts/check_requirement_wording.py` listed 149 warnings at the base (`workspace` 67, `embed` 36, `delivery` 42, `editing` 4); it lists 2 now, both `title-length` on SwRS-MDOKFSTUDIO-EDIT-139 and EDIT-140, advisory and outside the three scopes.
- Sources: requirements/tiers/strs and requirements/tiers/swrs of `workspace`, `embed`, `delivery`, scripts/check_requirement_wording.py, requirements/guidelines/project.guidelines.md.
- Tests: `test/build/test_check_requirement_wording.py` (recipe uses `--strict`, shipped bundle passes, no SHALL, 61 and 60 words, exception entry, malformed exception line); the markers of the test files followed the splits.

### CR-634: the Collaborative Flavored Markdown (CFM) specification; 1 use case and 4 behaviours added

Reason: tool authors and agents need one page that says how the Studio's Markdown is written, comment threads first, with examples that the tests prove.

- Added: StRS-MDOKFSTUDIO-DELIV-004 (a tool author learns the Studio's Markdown from its specification; actor "tool author", only in `delivery`) and SwRS-MDOKFSTUDIO-DELIV-038 (every example gives its stated result), -039 (pages with Markdown twins), -040 (each example beside its rendering) and -041 (a social card), numbered after SwRS-MDOKFSTUDIO-DELIV-035 to -037 of CR-623 and CR-624 on main, all `proposed`.
- Changed: SwRS-MDOKFSTUDIO-DELIV-013 now names nine site header links (CFM added between How we test and Gallery) and the CFM pages in its first scenario.
- Markers: `@implements_req` on `test/site/cfmSource.ts`, `test/site/cfmCapture.ts`, `test/site/cfmSpec.ts`; `@tests_req` on `test/core/render/cfmSpecExamples.test.ts` (038 S1 to S3) and `test/site/cfmSpec.browser.test.ts` (039 S1, 040 S1, 041 S1, with `@accepts_req` StRS-MDOKFSTUDIO-DELIV-004#S1); StRS-MDOKFSTUDIO-DELIV-004 joins the StRS that `@accepts_req` may sit under `test/site` for.
- Known issues: none added, none removed.
- Tests: `test/core/render/cfmSpecExamples.test.ts`, `test/site/cfmSpec.browser.test.ts`, `test/site/siteTheme.test.ts`, `test/site/siteLinks.test.ts`.
- Sources: docs/cfm/0.1/index.md.

### CR-631: a patched page keeps the identifiers of a radio group right; 1 scenario added

Reason: in a long document an edit sends only the changed blocks, and the page renumbered the blocks it kept below them without the `aria-owns` of a radio group, and without the key it recorded for them. A radio group of a list that mixes checkboxes and radio options could name elements that no longer exist, or the wrong option, and so could a list of radio options or a tab set a later patch carried again.

- Added: scenario S4 of SwRS-MDOKFSTUDIO-MDEXT-005 (after any sequence of content patches, the `aria-owns` of a radio group lists exactly the ids of its radios, in order, as in a page loaded after the edit). The normative sentence is unchanged; no requirement was created.
- Markers: `@implements_req` on `shiftSubtreePositions`, on the update of the recorded key (`shiftRecordedKey`) in `src/page/modules/contentMorph.ts`, and on `shiftIdentifierList` in `src/core/render/attributeShift.ts`; `@tests_req` (S4) on `test/page/modules/contentMorph.test.ts` and `test/page/contentPatchDeltaInChromium.test.ts`.
- Known issues: none added, none removed.
- Tests: `test/page/modules/contentMorph.test.ts` (shown failing on the previous code), `test/page/contentPatchDeltaInChromium.test.ts` (two edits one after the other; now part of `test:breakout`, so CI runs it with Chromium). The edit equality cases of the Blocks document that were marked as to-dos for this cause run as ordinary tests.
- Sources: src/page/modules/contentMorph.ts, src/core/render/attributeShift.ts.

## 2026-12-16

### Rewrite of the requirement texts, part 3b: review

Reason: the scope `review` now reads as the guidelines say, like the nine scopes of parts 1, 2 and 3 (editing): one short third-person title, one EARS sentence with one SHALL and the subject "Markdown OKF Studio" (the host or the page where the actor is the host or the page), no message name, setting key, attribute, pixel or millisecond value in a title or a statement, a third-person user need, and the cases as typed scenarios, the details in the Verification notes. The behaviour is unchanged.

- Scopes reworded: StRS and SwRS of `review` (8 StRS, 76 SwRS), plus the five new SwRS below.
- Splits (new ids by `okfreq new`, `proposed`, `relates_to` both ways; the original keeps its id, its main behaviour and the ids of its scenarios, with gaps), 5 new SwRS:
  - SwRS-MDOKFSTUDIO-REVIEW-007: S5 and S6 became SwRS-MDOKFSTUDIO-REVIEW-077 S1 and S2 (a changed card marks its removed and added words).
  - SwRS-MDOKFSTUDIO-REVIEW-007: S7 and S8 became SwRS-MDOKFSTUDIO-REVIEW-078 S1 and S2 (the changed blocks are found from line hunks).
  - SwRS-MDOKFSTUDIO-REVIEW-015: S3, S4 and S6 became SwRS-MDOKFSTUDIO-REVIEW-079 S1 to S3 (changes of one comments file run in turn and are written in one step).
  - SwRS-MDOKFSTUDIO-REVIEW-053: S3 to S5 became SwRS-MDOKFSTUDIO-REVIEW-080 S1 to S3 (the comment CLI lists threads with their code or picture target).
  - SwRS-MDOKFSTUDIO-REVIEW-054: the guidance on the waits left its S1 and became SwRS-MDOKFSTUDIO-REVIEW-081 S1 (the review skill tells the agent which wait to use and when to stop it).
  - The other candidates stayed one behaviour each, with the reason in the pull request (a refusal, a boundary or a second side of the same rule is a scenario, not a requirement).
- Markers: the `@tests_req` lines of every moved scenario now name the new id and fragment; the new parts got their own `@implements_req` at the code that produces their behaviour (`src/core/mapping/lineDiff.ts`, `src/core/mapping/wordDiff.ts`, `src/core/comments/commentStore.ts`, `skills/review/scripts/comment.py`, `skills/review/SKILL.md`), and the originals kept theirs only on the code that still serves them. A marker of `test/core/mapping/wordDiff.test.ts` that named a scenario of the cards for a test of the word comparison now names the word marks. `scripts/marker-baseline.json` did not grow.
- Rationale moved: the "Rationale" section of SwRS-MDOKFSTUDIO-REVIEW-051 (how the two maximums were calibrated) is now in its Verification notes, a SwRS having no Rationale section; its two scenario headings and its two numbers are untouched, so `test/build/perfKpi.test.ts` still reads them.
- Approved StRS reworded, form only, same meaning: StRS-MDOKFSTUDIO-REVIEW-001, StRS-MDOKFSTUDIO-REVIEW-002, StRS-MDOKFSTUDIO-REVIEW-004 and StRS-MDOKFSTUDIO-REVIEW-005 (title, description and user need). `approved_by` is the owner's email and `approved_at` the time of the rewording. A clause cut from a statement stays in the Rationale of the same StRS. The review skill requirements use "Markdown OKF Studio" as subject, as the owner decided.
- Meaning corrected, to what the code does: none found.
- Known issues: none added, none removed. SwRS-MDOKFSTUDIO-REVIEW-043, 044 and 076 keep theirs.
- Evidence: `scripts/check_requirement_wording.py` lists 124 warnings in `review` at the base (39 `description-length`, 5 `implementation-detail`, 33 `one-shall`, 4 `title-imperative` and 43 `title-length`) and none at the head; the 145 warnings of the other scopes are unchanged.
- Sources: requirements/tiers/strs/review and requirements/tiers/swrs/review, scripts/check_requirement_wording.py, requirements/guidelines/project.guidelines.md.
- Tests: none added; the markers of the test files followed the splits (comment lines only). `test/build/test_check_requirement_wording.py` keeps its case of the four imperative titles on their former titles, as the bundle no longer holds them.

### Rewrite of the requirement texts, part 3: editing

Reason: the scope `editing` now reads as the guidelines say, like the eight scopes of parts 1 and 2: one short third-person title, one EARS sentence with one SHALL and the subject "Markdown OKF Studio" (the host or the page where the actor is the host or the page), at most 60 words, no implementation detail in the title or description, a user need in the third person, and every refusal, boundary or failure a scenario with its kind. The text that left a statement went to "Rationale and constraints", to a scenario or to the Verification notes; no behaviour was added or removed.

- Scopes reworded: StRS and SwRS of `editing` (19 StRS, 133 SwRS), plus the four new SwRS below.
- Splits (new ids by `okfreq new`, `proposed`, `relates_to` both ways; the original keeps its id, its main behaviour and the ids of its scenarios, with gaps), 4 new SwRS:
  - SwRS-MDOKFSTUDIO-EDIT-005: S10 and S11 became SwRS-MDOKFSTUDIO-EDIT-134 S1 and S2 (a click near a horizontal rule opens its editor).
  - SwRS-MDOKFSTUDIO-EDIT-031: S7, S8, S9 and S11 became SwRS-MDOKFSTUDIO-EDIT-135 S1 to S4 (a change to an open block outside the preview ends its edit).
  - SwRS-MDOKFSTUDIO-EDIT-045: S3 became SwRS-MDOKFSTUDIO-EDIT-136 S1 (a move handle beside each list item in edit mode).
  - SwRS-MDOKFSTUDIO-EDIT-105: S1 to S3 became SwRS-MDOKFSTUDIO-EDIT-137 S1 to S3 (the Edit figure button of a hovered figure).
  - The other candidates stayed one behaviour each, with the reason in the pull request (a refusal, a boundary or a second side of the same rule is a scenario, not a requirement).
- Markers: the `@tests_req` lines of every moved scenario now name the new id and fragment; the new parts got their own `@implements_req` at the code that produces their behaviour, and the originals kept theirs only on the code that still serves them; a few fragments that already pointed at a scenario they did not describe were retargeted to the scenario the test checks; `scripts/marker-baseline.json` does not grow. The Main paths of StRS-MDOKFSTUDIO-EDIT-003, StRS-MDOKFSTUDIO-EDIT-004 and StRS-MDOKFSTUDIO-EDIT-007 cite SwRS-MDOKFSTUDIO-EDIT-134, SwRS-MDOKFSTUDIO-EDIT-135 and SwRS-MDOKFSTUDIO-EDIT-136 as options.
- Rationale moved: the owner decision of 2026-10-29 (a window blur commits and closes the open editor) left SwRS-MDOKFSTUDIO-EDIT-011 for "Rationale and constraints" of StRS-MDOKFSTUDIO-EDIT-004; the Verification notes of the SwRS cite it. A SwRS has no Rationale section.
- Approved StRS reworded, form only, same meaning: StRS-MDOKFSTUDIO-EDIT-003, StRS-MDOKFSTUDIO-EDIT-006, StRS-MDOKFSTUDIO-EDIT-009 and StRS-MDOKFSTUDIO-EDIT-015 (title, description and user need). `approved_by` is the owner's email and `approved_at` the time of the change. The owner agreed to a form-only rewording in the grill and reviews each one in the pull request before the merge.
- Meaning corrected, to what the code does: StRS-MDOKFSTUDIO-EDIT-002 (the user need now says a read-only file keeps its Edit button and a write is refused with a reason), StRS-MDOKFSTUDIO-EDIT-011 (four palette sets, not three), StRS-MDOKFSTUDIO-EDIT-012 ("in reach") and StRS-MDOKFSTUDIO-EDIT-016 (URL paste and file drop in the user need); SwRS-MDOKFSTUDIO-EDIT-004, SwRS-MDOKFSTUDIO-EDIT-038 and SwRS-MDOKFSTUDIO-EDIT-039 cited retired ids, now replaced by their new ids.
- Known issues: none added, none removed. Left as they are, listed in the pull request: SwRS-MDOKFSTUDIO-EDIT-004, 018, 022, 032 and 056, and the requirements that seem to belong to another scope (the raw-copy group SwRS-MDOKFSTUDIO-EDIT-054 to 069 and StRS-MDOKFSTUDIO-EDIT-010 to `preview`, SwRS-MDOKFSTUDIO-EDIT-107 to 110 to `workspace`, SwRS-MDOKFSTUDIO-EDIT-114 to `trust`).
- Evidence: `scripts/check_requirement_wording.py` lists 141 warnings in `editing` at the base (70 `description-length`, 8 `implementation-detail`, 20 `one-shall` and 43 `title-length`) and none at the head; the 268 warnings of the other scopes are unchanged (409 at the base, 268 at the head, 697 requirements checked then 701).
- Sources: requirements/tiers/strs/editing and requirements/tiers/swrs/editing, scripts/check_requirement_wording.py, requirements/guidelines/project.guidelines.md.
- Tests: none added; the markers of the test files followed the splits (comment lines only).

### CR-619: edit handles are built near the viewport; 3 SwRS added, 1 changed

Reason: turning edit mode on and opening a block read the whole page, so the cost grew with the document. The handles that take no room (the row and column handles of tables, the handles of list items, the insertion bars) are now built for the blocks near the viewport, and a toggle or a block open reads only what is near.

- Added (by `okfreq new`, `proposed`, derive from StRS-MDOKFSTUDIO-EDIT-007): SwRS-MDOKFSTUDIO-EDIT-138 (the handles are built near the viewport, the first Tab builds the rest), SwRS-MDOKFSTUDIO-EDIT-139 (a toggle and a block open read what is near; the cause named in the text), SwRS-MDOKFSTUDIO-EDIT-140 (with edit mode off no handle is visible, focusable or exported).
- Changed: SwRS-MDOKFSTUDIO-EDIT-020 (the insertion points are those of the blocks near the viewport, and of every block once the first Tab has built them).
- Reviewed, text unchanged: the `@implements_req` of editMode, tableRowMove, listItemMove, insertPoints, blankLines and blockEditor (SwRS-MDOKFSTUDIO-EDIT-002, EDIT-045, EDIT-049, TABLE-027 state behaviour, not when a handle is built) and SwRS-MDOKFSTUDIO-WORK-020 (S9 is about the geometry of the measured zone; the zone is unchanged).
- Markers: `@implements_req` on `handleZone.ts`, `mappedBlocks.ts` and the export attribute list; `@tests_req` on `test/page/editHandlesNearViewportInChromium.test.ts`.
- Known issues: none added, none removed.
- Tests: `test/page/editHandlesNearViewportInChromium.test.ts` (Tab order recorded on the previous code, edit mode off, counters at 250 and 1,000 blocks).
- Sources: src/page/features/handleZone.ts, src/page/features/mappedBlocks.ts, src/page/features/editMode.ts.

### Rewrite of the requirement texts, part 2: frontmatter, preview, tables, trust

Reason: the four scopes `frontmatter`, `preview`, `tables` and `trust` now read as the guidelines say, like the four of part 1 (CR-621): one short third-person title, one EARS sentence with one SHALL and the subject "Markdown OKF Studio" (the host or the page where the actor is the host or the page), at most 60 words, no implementation detail in the title or description, a user need in the third person, and every refusal, boundary or failure a scenario with its kind. The text that left a statement went to "Rationale and constraints" or to a scenario; no behaviour was added or removed.

- Scopes reworded: StRS and SwRS of `frontmatter` (7 StRS, 34 SwRS), `preview` (18 StRS, 69 SwRS), `tables` (8 StRS, 27 SwRS) and `trust` (7 StRS, 22 SwRS), plus the new SwRS below.
- Splits (new ids by `okfreq new`, `proposed`, `relates_to` both ways; the original keeps its id, its main behaviour and the ids of its scenarios, with gaps), 15 new SwRS:
  - SwRS-MDOKFSTUDIO-FM-010: S5 and S6 became SwRS-MDOKFSTUDIO-FM-035 S1 and S2 (the missing required fields named under the table).
  - SwRS-MDOKFSTUDIO-FM-027: S8 to S11 became SwRS-MDOKFSTUDIO-FM-036 S1 to S4 (the host ignores a malformed frontmatter save message).
  - SwRS-MDOKFSTUDIO-FM-032: S4 to S8 became SwRS-MDOKFSTUDIO-FM-037 S1 to S5 (the editor of an added field opens once).
  - SwRS-MDOKFSTUDIO-PREVIEW-012: S4 became SwRS-MDOKFSTUDIO-PREVIEW-070 S1 (an HTML block shows its literal opening tag in edit mode).
  - SwRS-MDOKFSTUDIO-PREVIEW-013: S3 became SwRS-MDOKFSTUDIO-PREVIEW-071 S1 (a table of contents block shows its literal marker in edit mode).
  - SwRS-MDOKFSTUDIO-PREVIEW-019: S6 and S8 became SwRS-MDOKFSTUDIO-PREVIEW-072 S1 and S2 (the toolbar bottom edge for the sticky palette).
  - SwRS-MDOKFSTUDIO-PREVIEW-023: S3 became SwRS-MDOKFSTUDIO-PREVIEW-073 S1 (a content table cell keeps a minimum width).
  - SwRS-MDOKFSTUDIO-PREVIEW-036: S5 to S7 became SwRS-MDOKFSTUDIO-PREVIEW-074 S1 to S3 (Fold all and Unfold all).
  - SwRS-MDOKFSTUDIO-PREVIEW-064: S2 became SwRS-MDOKFSTUDIO-PREVIEW-075 S1 (a collapsed toolbar unrolls once as a hint).
  - SwRS-MDOKFSTUDIO-TABLE-011: S9 became SwRS-MDOKFSTUDIO-TABLE-028 S1 (the table bar paints above the row and column handles).
  - SwRS-MDOKFSTUDIO-TABLE-014: S10 to S14 became SwRS-MDOKFSTUDIO-TABLE-029 S1 to S5 (a row splits into cells at every unescaped pipe).
  - SwRS-MDOKFSTUDIO-TABLE-024: S2 became SwRS-MDOKFSTUDIO-TABLE-030 S1 (the last cell shows the Tab new row hint).
  - SwRS-MDOKFSTUDIO-TRUST-005: S3 became SwRS-MDOKFSTUDIO-TRUST-023 S1 (the host insertions keep their place in the page).
  - SwRS-MDOKFSTUDIO-TRUST-010: S5 and S6 became SwRS-MDOKFSTUDIO-TRUST-024 S1 and S2 (each removal is recorded without alerting the reader).
  - SwRS-MDOKFSTUDIO-TRUST-012: S2 became SwRS-MDOKFSTUDIO-TRUST-025 S1 (the page drops window messages from a foreign sender).
- Markers: the `@tests_req` lines of every moved scenario now name the new id and fragment; the new parts got their own `@implements_req` at the code that produces their behaviour, and the originals kept theirs only on the code that still serves them (for example the five fold-all markers of SwRS-MDOKFSTUDIO-PREVIEW-036 moved to SwRS-MDOKFSTUDIO-PREVIEW-074); `scripts/marker-baseline.json` does not grow. The Main paths of the parent StRS cite each new SwRS (an option step where the moved behaviour is a variant of the path), and `docs/security-evidence.md` lists SwRS-MDOKFSTUDIO-TRUST-023 and SwRS-MDOKFSTUDIO-TRUST-024 next to their originals.
- Approved StRS reworded, form only, same meaning: StRS-MDOKFSTUDIO-PREVIEW-001, StRS-MDOKFSTUDIO-PREVIEW-004, StRS-MDOKFSTUDIO-PREVIEW-005, StRS-MDOKFSTUDIO-TABLE-001 and StRS-MDOKFSTUDIO-TRUST-007 (title, description and user need; for StRS-MDOKFSTUDIO-TABLE-001 the clauses of the statement went to the rationale). `approved_by` is the owner's email and `approved_at` the time of the change. The owner agreed to a form-only rewording in the grill (Q3 of this change request) and reviews each one in the pull request before the merge. The Main paths of StRS-MDOKFSTUDIO-PREVIEW-001 and StRS-MDOKFSTUDIO-PREVIEW-004 gained one citation per split part, with no new state.
- Meaning corrected, to what the code does: SwRS-MDOKFSTUDIO-FM-022 (malformed scenario headings, and a statement with two SHALL reduced to one); SwRS-MDOKFSTUDIO-FM-031 (title, and the scenario references of its detail line); StRS-MDOKFSTUDIO-FM-003, FM-004 and FM-007 (the actors "schema author" and "team lead" removed: not in the closed list). In `trust`, SwRS-MDOKFSTUDIO-TRUST-014 got the scenario ids S1 and S2 its headings lacked. `preview` and `tables`: none.
- Known issues: none added, none removed. Left as they are, listed in the pull request: SwRS-MDOKFSTUDIO-PREVIEW-061 lists its scenario S12 in a different order from its body; SwRS-MDOKFSTUDIO-TABLE-001 says pipe table while a plain list-table also opens the cell editor; the three existing known issues of `trust` (TRUST-004, 006 and 013) are unchanged; the scenarios no test marks (SwRS-MDOKFSTUDIO-TABLE-007 S17, SwRS-MDOKFSTUDIO-TABLE-027 S6, SwRS-MDOKFSTUDIO-PREVIEW-072 S1 and S2, and many in `frontmatter`, listed in the pull request); and the requirements that seem to belong to another scope (SwRS-MDOKFSTUDIO-FM-020 to `preview`, SwRS-MDOKFSTUDIO-PREVIEW-011, 012, 013, 070 and 071 to `delivery`, `gfm` or `myst`, SwRS-MDOKFSTUDIO-TRUST-018 and 019 to `embed`, StRS-MDOKFSTUDIO-TRUST-006 to `delivery`).
- Test input: `test/core/security/incrementalSanitizeCorpus.test.ts` runs over real files that the renderer splits into chunks (16384 characters or more). The rewording brought the body of SwRS-MDOKFSTUDIO-TABLE-022 from 16495 to 15957 characters, under the limit, and it was not padded: `REAL_SPLITTABLE_FILES` in `test/core/render/incrementalCorpus.ts` now points to a frozen copy of the former text, `test/fixtures/incremental-render/long-requirement.md`, with the assertions unchanged. The body of SwRS-MDOKFSTUDIO-PREVIEW-022 went from 16639 to 16665 characters and still splits.
- Evidence: `scripts/check_requirement_wording.py` lists 189 warnings in the four scopes at the base (87 `description-length`, 26 `implementation-detail`, 27 `one-shall`, 1 `title-imperative` and 48 `title-length`) and none at the head; the 410 warnings of the other scopes are unchanged (599 at the base, 410 at the head, 682 requirements checked then 697).
- Sources: requirements/tiers/strs and requirements/tiers/swrs of `frontmatter`, `preview`, `tables` and `trust`, scripts/check_requirement_wording.py, requirements/guidelines/project.guidelines.md.
- Tests: none added; the markers of the test files followed the splits (comment lines and titles only).

### CR-621: the requirements of `gfm`, `markdown-extensions`, `myst` and `diagrams` are rewritten under the new guidelines, and 11 SwRS are split off (part 1 of 4)

Reason: the four syntax scopes now read as the guidelines say: one short third-person title, one EARS sentence with one SHALL and the subject "Markdown OKF Studio" (the host or the page where the actor is the host or the page), at most 60 words, no implementation detail in the title or description, a user need in the third person, every refusal, boundary or failure a scenario with its kind, and the sections in the order of the guideline. The 23 StRS and the SwRS in force of the four scopes were all read against the code and tests they cite. Nothing the extension does changes: only the texts and the markers that follow a split. The wording checks stay advisory.

- Splits (new ids by `okfreq new`, `proposed`, `relates_to` both ways; the original keeps its id, its main behaviour and the ids of its scenarios, with gaps):
  - SwRS-MDOKFSTUDIO-GFM-011 (copy button): its S8 to S13 became SwRS-MDOKFSTUDIO-GFM-018 S1 to S6 (the host refuses an invalid copy request).
  - SwRS-MDOKFSTUDIO-GFM-014: S3 and S4 became SwRS-MDOKFSTUDIO-GFM-019 S1 and S2 (footnote); S5 and S6 became SwRS-MDOKFSTUDIO-GFM-020 S1 and S2 (pipe-table alignment); strikethrough stays.
  - SwRS-MDOKFSTUDIO-MYST-004: S4 and S5 became SwRS-MDOKFSTUDIO-MYST-027 S1 and S2 (dropdown admonitions collapse).
  - SwRS-MDOKFSTUDIO-MYST-018: S5 and S6 became SwRS-MDOKFSTUDIO-MYST-028 S1 and S2 (a `conf.py` change re-renders the previews).
  - SwRS-MDOKFSTUDIO-MYST-020: S2 became SwRS-MDOKFSTUDIO-MYST-029 S1 (an unclosed fence before a heading), with a new boundary S2 made from the closed-fence row of its S4; S5 became SwRS-MDOKFSTUDIO-MYST-030 S1, with a new boundary S2 made from its root and card rows (a `+++` line in a container).
  - SwRS-MDOKFSTUDIO-DIAG-001: S8 and S9 became SwRS-MDOKFSTUDIO-DIAG-045 S1 and S2 (compact size, author size); S7 became SwRS-MDOKFSTUDIO-DIAG-046 S1 (hidden while edited).
  - SwRS-MDOKFSTUDIO-DIAG-003: S7 became SwRS-MDOKFSTUDIO-DIAG-047 S1 (reuse of an identical earlier render).
  - SwRS-MDOKFSTUDIO-DIAG-016: S7, S9, S10 and S11 became SwRS-MDOKFSTUDIO-DIAG-048 S1 to S4 (include refusals before any process starts).
- Markers: the `@tests_req` lines of every moved scenario now name the new id and fragment (GFM-011 S8 to S11 to GFM-018, GFM-014 S3 and S4 to GFM-019, MYST-004 S4 and S5 to MYST-027, MYST-018 S5 and S6 to MYST-028, MYST-020 S2 and S5 to MYST-029 and MYST-030, DIAG-001 S7 to S9 to DIAG-045 and DIAG-046, DIAG-016 S7 and S9 to S11 to DIAG-048); the new parts got their own `@implements_req` at the code that produces them (GFM-018 to 020, MYST-027 to 030, DIAG-045 to 048), within the 3-id cap; `scripts/marker-baseline.json` is unchanged. The citations of the moved behaviour followed: Main paths of StRS-MDOKFSTUDIO-GFM-002, GFM-003, MYST-002, MYST-004, MYST-007, SwRS-MDOKFSTUDIO-EDIT-008 (DIAG-046), SwRS-MDOKFSTUDIO-WORK-011 (MYST-028) and `docs/security-evidence.md` (DIAG-048).
- Approved StRS reworded, form only, same meaning: StRS-MDOKFSTUDIO-GFM-003, StRS-MDOKFSTUDIO-MDEXT-001, StRS-MDOKFSTUDIO-DIAG-001 and StRS-MDOKFSTUDIO-DIAG-002 (title, description, and for MDEXT-001 the user need). `approved_by` is the owner's email and `approved_at` the time of the change. The owner agreed to a form-only rewording in the grill (Q2) and reviews each one in the pull request before the merge; the old and new texts are side by side in its body. No other approved StRS is in the four scopes; the 10 `myst` StRS are all proposed.
- Meaning corrected, to what the code does: StRS-MDOKFSTUDIO-GFM-003 frontmatter scenario S2 title (aligned with its path); SwRS-MDOKFSTUDIO-GFM-004 `project`; StRS-MDOKFSTUDIO-MDEXT-002 (its description claimed a refusal that belongs to SwRS-MDOKFSTUDIO-MDEXT-006); StRS-MDOKFSTUDIO-MYST-007 to MYST-010 rationale (they cited MYST-007 as the source of their content, now "an earlier, broader StRS of the MyST scope (retired)"); the SwRS-MDOKFSTUDIO-MYST-004 marker of the nested-delimiters test (S4 to S2, the dropdown scenario did not apply) and the dropdown marker removed from the dark titled-admonition visual scenario (its fixture holds no dropdown); the stale `MYST-020#S5` markers of the unclosed-directive tests; SwRS-MDOKFSTUDIO-MYST-018 verification notes (entry code and source); the range "SwRS-MDOKFSTUDIO-DIAG-033 to 137" of StRS-MDOKFSTUDIO-DIAG-008 (now 033 to 036); the `project` of SwRS-MDOKFSTUDIO-MYST-022 and MYST-023 stays to be set by a later CR.
- Left as they are, listed in the pull request: the scenarios no test marks (among them GFM-014 S2, GFM-018 S5 and S6, GFM-020 S1 and S2, DIAG-047 S1, and the `myst` list); the requirements that seem to belong to another scope (`gfm` display rules and copy button to `preview`; MYST-026 to `embed`; MYST-011 and MYST-012 to `editing`; MYST-018, 019 and 028 to `workspace`); the empty Main paths of StRS-MDOKFSTUDIO-MDEXT-001 and StRS-MDOKFSTUDIO-MYST-001.
- Evidence: `scripts/check_requirement_wording.py` lists 85 warnings in the four scopes at the base (29 `description-length`, 20 `implementation-detail`, 15 `one-shall`, 21 `title-length`) and none at the head; the 598 warnings of the other scopes are unchanged (683 at the base, 598 at the head, 671 requirements checked then 682). `okfreq trace`: 565 implemented and 567 tested SwRS at the base, 576 and 576 at the head; for every SwRS not split the files and the fragment marker counts are equal; `okfreq validate --check-links` 0 errors; `just check-markers`, `just requirements-lint` and `just requirements-ids-check` pass.
- Sources: requirements/tiers/strs and requirements/tiers/swrs of `gfm`, `markdown-extensions`, `myst` and `diagrams`, scripts/check_requirement_wording.py, requirements/guidelines/project.guidelines.md.
- Tests: none added; the markers of the test files followed the splits (comment lines only).

### CR-617: the placement check of a comment renders with the shown page's context, so a `conf.py` with extensions no longer sends a comment action to a full render (SwRS-MDOKFSTUDIO-REVIEW-076, SwRS-MDOKFSTUDIO-MYST-018, SwRS-MDOKFSTUDIO-MYST-019, SwRS-MDOKFSTUDIO-REVIEW-046)

Reason: the check that places a new comment rendered the "before" and "after" pages with no source path and no enabled extensions, so a document under a `conf.py` with MyST extensions was sent to a full render by `send()` (a known issue of SwRS-MDOKFSTUDIO-REVIEW-076). The check now gets the render context of the shown page, built from the shown render's inputs.

- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-076 (new scenario S8: the five comment actions render the document 0 times under a `conf.py` with extensions; the conf.py known issue is removed, the 500 ms known issue is reworded), SwRS-MDOKFSTUDIO-REVIEW-046, SwRS-MDOKFSTUDIO-MYST-018 and SwRS-MDOKFSTUDIO-MYST-019 (related lines).
- Sources: src/core/render/mystRenderContext.ts, src/core/render/renderPipeline.ts, src/core/comments/inFilePlacement.ts, src/core/comments/inFileMove.ts, src/session/features/placementContext.ts, src/session/features/threadChanges.ts, src/session/features/comments.ts.
- Tests: test/session/threadChangeSession.test.ts, test/page/threadCreateInChromium.test.ts, test/core/comments/placementCheckCost.test.ts.

Second commit, the diagnostics: a diagnostic on or below the first changed line no longer renders (the other known issue of SwRS-MDOKFSTUDIO-REVIEW-076). Its line moves with the text through the line map of the update, in the stage, in the status region of the page (the message names the lines whose number moved) and in the Problems panel (after the page confirmed); a diagnostic on a line the action writes still renders.

- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-076 (new scenario S9; the diagnostics known issue is removed, the sentence on diagnostics in the thread-only rule and in S5 follows), SwRS-MDOKFSTUDIO-MYST-018 (related line).
- Sources: src/core/comments/threadChangeDiagnostics.ts, src/core/comments/threadChangeUpdate.ts, src/core/protocol/hostToPage.ts, src/page/features/threadChange.ts, src/session/features/threadChanges.ts, src/session/features/diagnostics.ts, src/session/features/documentComments.ts.
- Tests: test/session/threadChangeSession.test.ts, test/page/threadChangeInChromium.test.ts, test/core/comments/threadChangeDiagnostics.test.ts, test/core/protocol/hostToPage.test.ts.

### CR-620: the requirements are restructured into 13 scopes, renumbered from 001, with one wording (all StRS and SwRS ids)

Reason: the 16 scopes copied the e2e groups, so a syntax scope mixed CommonMark, GFM and MyST and product areas were cut by test group. The bundle now has 13 scopes and tokens: `gfm` (GFM), `markdown-extensions` (MDEXT), `myst` (MYST), `diagrams` (DIAG), `frontmatter` (FM), `preview` (PREVIEW), `editing` (EDIT), `tables` (TABLE), `review` (REVIEW), `workspace` (WORK), `trust` (TRUST), `embed` (EMBED) and `delivery` (DELIV). `gfm` holds only GFM 0.29 (CommonMark included) and the extras GitHub documents, fenced code blocks included; the Studio's own syntax inventions are in `markdown-extensions`; the code directive and the list-table and `{table}` rendering are in `myst`. The scopes are no longer the e2e groups of `test/shared/e2eGroups.ts`.

- One-time exception to "IDs are never reused or hand-allocated" and "never delete a file without `okfreq retire`" (constitution, section 1; project guideline "Identifiers"), in two parts: the 672 retired requirement files were deleted without `okfreq retire`, and every in-force id was renumbered from 001 per tier and new scope by `scripts/requirements_renumber.py` (665 requirements in force before, 671 after: six split parts), the old tokens being reused. The rule holds again from this commit.
- Mapping: [requirements/id-mapping-2026-12.md](../id-mapping-2026-12.md) (every old id, its new id and the reason; the scenario renumbering of the six splits; the moves out of `rendering-core` and `code-blocks`; the hand changes) and its machine form `requirements/id-mapping-2026-12.csv`. Read any old id in history, in the changelog or in the release notes through it.
- Moves out of `rendering-core` and `code-blocks`: 67 named moves, among them 29 requirements of `rendering-core` to `delivery`, the embed requirements of seven scopes to `embed`, four requirements of `gfm` to `markdown-extensions` and the fenced code blocks to `gfm`; the list with the reason of each is in the mapping.
- Split in two (new ids in the mapping): StRS-MDOKFSTUDIO-GFM-002 and SwRS-MDOKFSTUDIO-GFM-009 and SwRS-MDOKFSTUDIO-GFM-016 (`gfm` and `markdown-extensions`), SwRS-MDOKFSTUDIO-GFM-021 (`editing` and `markdown-extensions`), StRS-MDOKFSTUDIO-CODE-001 (`gfm` and `myst`), SwRS-MDOKFSTUDIO-CODE-039 (`preview` and `myst`); the scenarios and the markers follow their part, and the two parts of a split cite each other in `relates_to`.
- Rendering-core moves to `gfm`: 6 requirements of `rendering-core` read as GFM constructs (the others went to `preview` (17), `delivery` (29) and `embed` (3)); the table of each is in the mapping, "Moves out of rendering-core and code-blocks".
- Code-block assignments: the 12 `code-blocks` requirements went 8 to `gfm` (fenced code, highlighting, copy), 3 to `myst` (the code directive: file name, caption, emphasized lines) and 1 to `preview`; SwRS-MDOKFSTUDIO-CODE-039 and StRS-MDOKFSTUDIO-CODE-001 are split between those scopes. The reason of each is in the mapping. No `table-editing` requirement specifies how a table renders (the 35 were read), so none moved.
- Hand changes: the citations the script did not map by rule (retired ids replaced by their successors, the re-parented relations, a captured parity corpus) and the 71 citations of the split requirements (53 without a fragment, 18 with several parts) were read one by one and set by hand to the part they mean; the 89 entries, grouped by file, are in the mapping under "Hand changes". Open points for the owner (the table tints and the dark background by setting in `gfm`) are in the mapping too.
- Approved StRS: the 16 approved StRS got new ids and a new `approved_at` (2026-12-16, `approved_by` kept); their wording is unchanged except the two parts of the former StRS-MDOKFSTUDIO-GFM-002 (StRS-MDOKFSTUDIO-GFM-003 and StRS-MDOKFSTUDIO-MDEXT-001), whose wording is divided and whose meaning changes. The owner agreed in principle (Q8) and re-approves them at the merge.
- StRS-MDOKFSTUDIO-MDEXT-001 (approved) was reworded to the Studio-only additions it derives: legacy bold alert markers and coloured spans with safe colours; GitHub alerts and footnotes stay in StRS-MDOKFSTUDIO-GFM-003. Its `approved_by` and `approved_at` are kept, and it needs the owner's re-approval before the merge.
- Wording: `scripts/check_requirement_wording.py` warns, without failing, on a description with no or more than one SHALL, more than 60 words, inline code or pixel and millisecond values, and a title over 70 characters or starting with an imperative verb; the rules are in the project guideline ("Statement", "Title").
- Evidence: `requirements_renumber.py --check` compares the marker lines and the citations of the base and of the head through the mapping; its result at the head: 665 requirements in force at the base, 671 at the head, 6 parts of splits; 9536 marker lines at the base, 9556 at the head; 1976 files, 13418 occurrences compared, 52 hand changes matched; passed.
- Sources: scripts/requirements_renumber.py, scripts/check_requirement_wording.py, requirements/config.yml, .agents/constitution.md, requirements/guidelines/project.guidelines.md, test/site/requirementsViewer/.
- Tests: test/build/test_requirements_renumber.py, test/build/test_check_requirement_wording.py, test/site/requirementsViewer/scopes.test.ts.

### CR-618: undo and redo work in the raw YAML field of the properties table and in the other typed-text fields (SwRS-MDOKFSTUDIO-FM-028, SwRS-MDOKFSTUDIO-EDIT-015)

Reason: on macOS, Cmd+Z in the raw YAML box did nothing in the box and undid the document, because the page only stopped the key and the browser does not undo on Cmd+Z by itself.

- SwRS-MDOKFSTUDIO-FM-028, scenario S10 is a table: the page cancels the undo and redo keys, stops them and applies one native undo or redo (`document.execCommand`) in every field of the properties table (the raw YAML box, the value, key and list item editors, the "New field name" and custom key inputs) and, by the same rule, in the comment and reply boxes, the label rename field, the picker search and the find and replace fields. Cmd+Y on macOS, an IME composition and a select only stop the key.
- SwRS-MDOKFSTUDIO-EDIT-015, scenario S6 says the page applies the undo itself in a frontmatter field; the block and table-cell text boxes keep their VS Code key bindings.
- Code: `src/page/modules/fieldUndoKey.ts`, used by `keepUndoInControl`. No host, protocol or key binding change.

### CR-612: the frontmatter schemas are validated by an interpreter that evaluates no string, so the embed validates under a strict content policy (SwRS-MDOKFSTUDIO-LIFE-215, SwRS-MDOKFSTUDIO-FMSCHEMA-084, SwRS-MDOKFSTUDIO-FMSCHEMA-023, SwRS-MDOKFSTUDIO-FMSCHEMA-024)

Reason: Ajv compiles a schema with `new Function`, which a page policy without `unsafe-eval` refuses, so the embed showed "Schema validation failed to run" under the desktop application's policy (a known issue kept as a `todo` test). The project now validates with its own interpreter of JSON Schema draft 2020-12 (`src/core/frontmatter/jsonSchema/`, closures, no generated code), proved equal to Ajv 8.20.0 on a corpus of schemas and values (validity, ordered errors, throw timing) and on seeded random schemas; Ajv leaves the shipped bundles and becomes a development dependency. The embed build scans the inputs of the host bundle and of the render worker for `eval(`, `new Function` and `Function(`, against an allowlist.

- Changed (proposed): SwRS-MDOKFSTUDIO-LIFE-215 (S3 turned from a known issue into the validation under the policy, new S4: the build refuses an unlisted evaluation of a string as code), SwRS-MDOKFSTUDIO-FMSCHEMA-023 and SwRS-MDOKFSTUDIO-FMSCHEMA-024 (the validator, not Ajv, refuses the schema).
- Markers: SwRS-MDOKFSTUDIO-FMSCHEMA-084 on the interpreter, SwRS-MDOKFSTUDIO-LIFE-215 on `buildChecks`.
- Sources: src/core/frontmatter/jsonSchema/, src/core/frontmatter/schemaValidator.ts, scripts/embed-package.mjs, scripts/embed-page-assets.mjs, scripts/embed-eval-allowlist.json, THIRD-PARTY-NOTICES.md, package.json.
- Tests: test/core/frontmatter/schemaValidatorParity.test.ts, test/core/frontmatter/schemaInterpreterEvalFree.test.ts, test/build/embedPackageChecks.test.ts, test/build/noAjvInBundles.test.ts, test/embed/rendering.test.ts.

### CR-614 step 1: one reference no longer costs the whole document (SwRS-MDOKFSTUDIO-LIFE-069)

Reason: one link definition, label or `{ref}`, `{numref}` or `{eq}` role anywhere in a long document sent all of it to the full render, so every edit cost the size of the document. A chunk now takes what it needs from the rest of the document, computed once per render: the link definitions of other chunks that it uses and the counts of figures, tables and equations before it; both are part of its cache key, and only of the chunks that use them. A reference to a label of another chunk, a footnote and a table of contents marker still send the document to the full render. The measured saving is not known yet.

- Added (proposed): SwRS-MDOKFSTUDIO-LIFE-069 S14 (a reference construct is read per chunk, and which ones keep the full render).
- Sources: src/core/render/incrementalRender.ts, src/core/render/mystRenderer.ts.
- Tests: test/core/render/referenceChunks.test.ts, test/core/render/incrementalRender.test.ts, test/core/security/incrementalSanitizeCases.ts, test/page/editEqualityCorpus.ts.

## 2026-12-15

### CR-616: the watcher reports a save made while it starts (SwRS-MDOKFSTUDIO-REVIEW-232)

Reason: the review skill's watcher read a file, then recorded its size and time. A save landing in between was kept beside the old content and never reported (exit code 3), proved on a copy of the watcher with a 1 s pause. It now records the size and time before it reads the file.

- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-232 (normative text and description; S7 a save made while the watcher starts is reported).
- Sources: skills/review/scripts/watch.py.
- Tests: test/build/test_review_skill.py.

### CR-614 lot 0: an edited page is proved equal to a loaded page (SwRS-MDOKFSTUDIO-LIFE-069)

Reason: the CR makes each edit cost only the block it changes, and the saving is worth keeping only if the page that took the edits stays the page a fresh load shows. Lot 0 adds the measures and the proof before any product change: the performance campaign gains a `references` document, a `thread` journey, the `editModeLeave` key and the `--profile-commits` option, and an equality corpus is run in the preview page and through `createStudio` in Chromium.

- Added (proposed): SwRS-MDOKFSTUDIO-LIFE-069 S13 (an edited page equals a freshly loaded page: content, comment highlights, diagnostics and edit handles, edit mode off and on, after undo; each case states the render path it must take).
- Tests: test/page/editEqualityInChromium.test.ts, test/host-web/editEqualityInChromium.test.ts, test/page/editEqualityCorpus.ts, test/page/editEqualitySharding.test.ts (the two Chromium tests run in visual parts 2 to 4, one shard each, not in part 1), test/build/perfCampaign.test.ts, test/build/perfComplexDocument.test.ts.

## 2026-12-14

### Accelerate rendering, sanitization, patching, layout, and diagram scheduling with lower memory (SwRS-MDOKFSTUDIO-CORE-001, SwRS-MDOKFSTUDIO-LIFE-069, SwRS-MDOKFSTUDIO-TRUST-059, SwRS-MDOKFSTUDIO-DIAG-009, SwRS-MDOKFSTUDIO-TRUST-104)

Reason: large documents (500 kB – 2 MB) spent over 1.3 s on host re-render and sanitization per edit, shipped multi-megabyte HTML payloads on every content patch, triggered cascading 60k-node layouts at startup, tore down all comment marks on kept blocks, and blocked first paint with offscreen diagrams. Added a direct linear AST-to-HTML writer (`fastMystToHtml.ts`), bounded per-section incremental render and sanitization caches (`incrementalRender.ts`, `incrementalSanitize.ts`) with full-document fallbacks for cross-section constructs, surgical chunk-delta content patching (`contentPatchDelta.ts`, `contentMorph.ts`), batched layout reads/writes (`firstClearance.ts`, `alignedFloat.ts`, `firstBlockMark.ts`, `stickyHeadings.ts`, `widthMode.ts`, `scrollCore.ts`, `contentPatch.ts`), disconnected-only comment mark pruning (`commentPlacements.ts`, `commentThreads.ts`), and viewport-first cooperative diagram scheduling with export/print flush (`diagramQueue.ts`). 

Validation (CR-613): the page the per-chunk sanitizer builds is now proved equal to the whole-page sanitizer (SwRS-MDOKFSTUDIO-TRUST-104, proposed, derives from the proposed StRS-MDOKFSTUDIO-TRUST-006). Differences found and fixed: navigation answers re-checked on a cache hit, attribute-scoped line and block renumbering, a depth bound and a self-contained check that send a chunk to the whole-page path, no chunk cut after a list or indented line, a bare `data-*` attribute in the fast writer. Added (proposed): SwRS-MDOKFSTUDIO-LIFE-069 S11 (a large document patches only the changed chunks) and S12 (a refused chunk delta loads the whole document), SwRS-MDOKFSTUDIO-DIAG-009 S8 (diagrams near the viewport are drawn first). Fixed: a delta no longer rebuilds every top-level element of its changed chunk: the page keys the incoming elements against the old ones as a full patch does, so a comment creation rebuilds 1 to 3 blocks, not about 2000 (S11 reworded). Fixed: the host record of the properties table is updated on a properties table refresh (SwRS-MDOKFSTUDIO-FMSCHEMA-004).

- Sources: src/core/render/fastMystToHtml.ts, src/core/render/attributeShift.ts, src/core/security/fragmentDepth.ts, src/session/features/frontmatter.ts, src/core/render/incrementalRender.ts, src/core/render/mystEngine.ts, src/core/render/mystRenderer.ts, src/core/render/mystTypes.ts, src/core/render/renderPipeline.ts, src/core/render/mystInlineTransforms.ts, src/core/render/mystGridToctree.ts, src/core/render/highlight.ts, src/core/security/html-sanitizer.ts, src/core/security/incrementalSanitize.ts, src/core/preview/contentPatch.ts, src/core/preview/contentPatchDelta.ts, src/core/protocol/hostToPage.ts, src/session/webview.ts, src/session/features/pageDocument.ts, src/session/features/rendering.ts, src/page/modules/firstClearance.ts, src/page/modules/alignedFloat.ts, src/page/modules/firstBlockMark.ts, src/page/modules/widthMode.ts, src/page/modules/contentMorph.ts, src/page/modules/commentPlacements.ts, src/page/modules/commentThreads.ts, src/page/modules/diagramQueue.ts, src/page/modules/diagramRuntime.ts, src/page/modules/mermaidCache.ts, src/page/modules/mermaidPreview.ts, src/page/modules/plantumlPreview.ts, src/page/modules/vegaPreview.ts, src/page/modules/exportSnapshot.ts, src/page/features/stickyHeadings.ts, src/page/features/scrollCore.ts, src/page/features/contentPatch.ts.
- Tests: test/core/render/incrementalRender.test.ts, test/core/render/attributeShift.test.ts, test/core/render/chunkedRenderEqualsWhole.test.ts, test/core/render/fastMystToHtml.test.ts, test/core/security/incrementalSanitizeAttacks.test.ts, test/core/security/incrementalSanitizeCorpus.test.ts, test/core/security/incrementalSanitizeKey.test.ts, test/host/contentPatchDelta.test.ts, test/page/contentPatchDeltaInChromium.test.ts, test/session/linkEnrichment.test.ts, test/core/security/incrementalSanitize.test.ts, test/page/modules/diagramQueue.test.ts, test/page/modules/contentMorph.test.ts, test/core/protocol/hostToPage.test.ts.

## 2026-12-12

### CR-609: the no-network promise has a StRS and a build test, and three development files leave the VSIX (SwRS-MDOKFSTUDIO-TRUST-103, SwRS-MDOKFSTUDIO-TRUST-092, SwRS-MDOKFSTUDIO-DIAG-145)

Reason: `SECURITY.md` said the extension makes no network call of its own with no test behind it, and `release-notes.md`, `.python-version` and `tsconfig.vscode-min.json` shipped in the VSIX although no extension code reads them. A build test now rebuilds the head, reads the host bundles and the shipped Python files and fails on a Node.js network module outside an allowlist, a call of `fetch`, `WebSocket` or `XMLHttpRequest`, or a Python network import; `.vscodeignore` excludes the three files and the package allowlist no longer lists them.

- Added: StRS-MDOKFSTUDIO-TRUST-015 (approved by the owner on 2026-12-11, wording as approved; the time of day was not recorded), SwRS-MDOKFSTUDIO-TRUST-103 (proposed; S1 the shipped code names no network module or call, S2 a network use fails the check).
- Changed (proposed): SwRS-MDOKFSTUDIO-TRUST-092 (S3 and S4: the three files are excluded and the contract fails without them), SwRS-MDOKFSTUDIO-DIAG-145 (S5: an inherited `PLANTUML_ALLOWLIST_URL` or `PLANTUML_SECURITY_PROFILE` does not reach PlantUML; renderer options and a real child process).
- Marker anchor: SwRS-MDOKFSTUDIO-TRUST-103 on `src/node-services/hostBundle.markers.ts`, a companion of `esbuild.mjs`.
- Sources: .vscodeignore, scripts/package-content-allowlist.txt, esbuild.mjs.
- Tests: test/security/builtPackage.test.ts, test/security/networkScan.test.ts, test/security/package-contract.test.ts, test/core/render/plantUmlRenderer.test.ts, test/node-services/processRunner.test.ts.

### CR-606: the sizes the preview reads and writes are bounded (SwRS-MDOKFSTUDIO-FMSCHEMA-093, SwRS-MDOKFSTUDIO-BLOCK-291)

Reason: a schema pattern such as `^(a+)+$` could freeze the host for minutes on a short value, a linked file was read whole for a tooltip, an edit of any size could be posted to the host, the page policy still allowed a script from the webview source and a link tooltip showed an absolute path. The pattern is now refused by a static rule (nested or ambiguous quantifiers, backreferences, over 1024 characters) and a value over 2048 characters is not matched, with a warning on the field; a linked file is read for its first 64 KiB; a block edit over 1 MiB and a field name over 1024 characters are refused in the page and by the validator; `script-src` is the page nonce alone; the discovery answer carries a relative path.

- Added (proposed): SwRS-MDOKFSTUDIO-FMSCHEMA-093 (S1 a catastrophic pattern is not run, S2 a value over 2048 characters), SwRS-MDOKFSTUDIO-BLOCK-291 (S1 a block edit over the cap stays open, S2 a message over the cap is refused by the host).
- Changed (proposed): SwRS-MDOKFSTUDIO-FMSCHEMA-084 (the not-checked warning), SwRS-MDOKFSTUDIO-FMSCHEMA-067 (the 64 KiB read), SwRS-MDOKFSTUDIO-TRUST-012 (script-src is the nonce alone), SwRS-MDOKFSTUDIO-TOOLBAR-079 and SwRS-MDOKFSTUDIO-TOOLBAR-085 (a relative path).
- Sources: src/core/frontmatter/patternGuard.ts, src/core/frontmatter/fileLinks.ts, src/core/protocol/editLimits.ts, src/core/protocol/pageToHost.ts, src/core/security/csp.ts, src/session/features/links.ts, src/page/features/blockEditor.ts, src/page/features/frontmatterEditor.ts.
- Tests: test/core/frontmatter/patternGuard.test.ts, test/core/frontmatter/fileLinks.test.ts, test/core/protocol/pageStateMessages.test.ts, test/page/runtimeEditTooBig.test.ts, test/page/chartCsp.test.ts, test/session/toolbarReq.requirements.test.ts.

### CR-605: a repository's settings cannot start a program or widen the link roots (SwRS-MDOKFSTUDIO-TRUST-102, SwRS-MDOKFSTUDIO-DIAG-145)

Reason: a workspace or folder settings file could turn on the Java engine (`plantuml.useJar`), choose the program it runs (`plantuml.jarPath`, or a bare `java` or `plantuml` found in the document's folder), widen the link roots (`frontmatter.allowOutsideWorkspaceLinks`, `bundleRoot`, `projectRoot`), and the PlantUML process inherited the whole environment of the host. The three first settings now have the scope `machine` and are read from the user settings only; VS Code drops their repository value without telling the extension, so the host reads the settings files itself and the preview names each ignored setting. A repository `bundleRoot` or `projectRoot` counts only inside a workspace folder. A relative `jarPath` is always refused, a bare command is always resolved from the PATH, and the process gets an allowlist of the environment.

- Added (proposed): SwRS-MDOKFSTUDIO-TRUST-102 (S1 the manifest scopes, S2 a repository value is ignored and named, S3 a host without the scopes port, S4 a root outside every workspace folder is ignored, S5 a root inside and a user root are used), SwRS-MDOKFSTUDIO-DIAG-145 (S1 only allowlisted variables, S2 no Java option variable, S3 the PLANTUML variables are the extension's, S4 a real process sees no host secret).
- Changed (proposed): SwRS-MDOKFSTUDIO-DIAG-084 (a relative `jarPath` is refused for every document and a bare command is found on the PATH on every platform: the S3 and S11 rows move to the new S12), SwRS-MDOKFSTUDIO-FMSCHEMA-050 (a repository root counts only inside a workspace folder; `allowOutsideWorkspaceLinks` from the user settings), SwRS-MDOKFSTUDIO-DIAG-024 (S8: the scope of `useJar` and `jarPath`, the `jarPath` description), SwRS-MDOKFSTUDIO-DIAG-089, SwRS-MDOKFSTUDIO-DIAG-097 and SwRS-MDOKFSTUDIO-LIFE-195 (related requirements and notes).
- Markers: SwRS-MDOKFSTUDIO-TRUST-102 on `src/session/restrictedSettings.ts`, `machineSettingNames` and `RenderingController`; SwRS-MDOKFSTUDIO-DIAG-145 on `src/core/render/plantUmlEnvironment.ts`.
- Sources: src/core/configuration/settingsRegistry.ts, src/core/render/plantUmlRenderer.ts, src/core/render/plantUmlEnvironment.ts, src/core/render/plantUmlHost.ts, src/core/frontmatter/fileLinks.ts, src/core/frontmatter/fileLinkTypes.ts, src/session/restrictedSettings.ts, src/session/sessionFactory.ts, src/session/hostEvents.ts, src/session/features/rendering.ts, src/session/features/plantUml.ts, src/node-services/processRunner.ts, src/node-services/settingsFiles.ts, src/node-services/jsonc.ts, src/host-vscode/vscodeHost.ts, src/host-vscode/workspaceSettingsFiles.ts, src/host-api/settingScopes.ts, src/host-api/processRunner.ts.
- Tests: test/security/package-contract.test.ts, test/core/render/plantUmlRenderer.test.ts, test/core/render/plantUmlEngine.test.ts, test/core/render/plantUmlEnvironment.test.ts, test/core/frontmatter/linkRootConfinement.test.ts, test/node-services/processRunner.test.ts, test/node-services/settingsFiles.test.ts, test/session/restrictedSettings.test.ts, test/integration/restrictedSettings.test.ts.

### CR-607: the frontmatter is analysed once per edit and a preview watches only what its render reads (SwRS-MDOKFSTUDIO-LIFE-218, SwRS-MDOKFSTUDIO-FMSCHEMA-063, SwRS-MDOKFSTUDIO-BLOCK-191)

Reason: an edit analysed the frontmatter twice with no link (the 300 ms table refresh and the render) and resolved its links through the file system each time, and every preview held a recursive `**/*` watch of its whole resource root, whose events each cost a real-path resolution. The frontmatter is now analysed once per revision, the analysis is kept with a key of the revision and the settings, and the links are resolved again only when a link-bearing value, a setting, a linked target, the filename-stem index or a click says so. A preview now holds one non-recursive watch (`*`) per folder of the files its render reads (the shown document, the files of its last good render, the linked targets and the PlantUML includes), shared by the previews of that folder, and an event of any other file is dropped before any file system call. Today's dependencies are kept: a plain local image and a missing include are not dependencies, so their change was never noticed and still is not.

Round 2: the render now carries its resolved links at once, so a ready render was shown before the page reported ready for it, and the first ready report of that render (the page finishing its load, `blockEditOpen: false`) released the edit lock an edit had just taken on it; the next change event then rendered over the edit (`22 !== 21` in the real-window editing step). That report no longer releases an edit that opened before the page was ready; the next one with no open editor, a page already ready and a newer render release it as before.

Round 4: after the rebase on the root settings of CR-605, the analysis key also holds where each link root comes from (`user` or `workspace`) next to the roots, so a root that changes source is analysed again.

- Added (proposed): SwRS-MDOKFSTUDIO-LIFE-218 (S1 folders of what the render reads, S2 the folders follow the render, S3 host that cannot watch files, S4 a file nothing depends on, S5 previews of one folder share its watch).
- Changed (proposed): SwRS-MDOKFSTUDIO-BLOCK-191 (S6 the first ready report of the render an edit opened on, before the page was ready, keeps the lock), SwRS-MDOKFSTUDIO-LIFE-044 (S2 the event of an unused file is dropped early; S6 created or deleted dependency; S7 deleted and recreated shown file), SwRS-MDOKFSTUDIO-LIFE-143 (S3 releases the watch of each folder), SwRS-MDOKFSTUDIO-DIAG-053 (S4 the folder of a remembered include is watched; the session test of the include event now exists), SwRS-MDOKFSTUDIO-FMSCHEMA-043 (S5 one analysis per revision; the order of the refresh and the render is not claimed), SwRS-MDOKFSTUDIO-FMSCHEMA-063 (S12 links resolved once per revision; the main text allows links shown resolved at once), SwRS-MDOKFSTUDIO-FMSCHEMA-073 (S9 the next analysis resolves the links again after a click).
- Not changed: SwRS-MDOKFSTUDIO-FMSCHEMA-066 is superseded by SwRS-MDOKFSTUDIO-FMSCHEMA-063, which carries the change.
- Markers moved with the code: SwRS-MDOKFSTUDIO-LIFE-044 and SwRS-MDOKFSTUDIO-LIFE-218 (to `src/session/dependencyWatch.ts`, the folder watch that replaces the recursive watch of `sessionFactory.ts`); SwRS-MDOKFSTUDIO-FMSCHEMA-043, SwRS-MDOKFSTUDIO-FMSCHEMA-063 and SwRS-MDOKFSTUDIO-FMSCHEMA-073 stay on the frontmatter controller and the link controller; SwRS-MDOKFSTUDIO-BLOCK-191 stays on `editLock.ts` and `blockEdits.ts`.
- Sources: src/core/state/editLock.ts, src/session/features/blockEdits.ts, src/session/dependencyWatch.ts, src/session/sessionFactory.ts, src/session/previewSession.ts, src/session/previewManager.ts, src/session/hostEvents.ts, src/session/features/frontmatter.ts, src/session/features/rendering.ts, src/session/features/links.ts, src/session/features/plantUml.ts, src/core/frontmatter/fileLinks.ts, src/core/frontmatter/okfFrontmatter.ts, src/core/frontmatter/frontmatterValidate.ts, src/core/render/buildQueue.ts, src/core/render/plantUmlIncludes.ts.
- Tests: test/session/editLockReadyRace.test.ts, test/core/state/editLock.test.ts, test/session/frontmatterOnce.test.ts, test/session/dependencyWatch.test.ts, test/session/eventFanOut.test.ts, test/host/lifeReq.requirements.test.ts.

### CR-604: edit mode restyles little on a live update of a large document (SwRS-MDOKFSTUDIO-BLOCK-290, SwRS-MDOKFSTUDIO-TABLE-127)

Reason: with edit mode on, a live update of a large document restyled thousands of elements that did not change: the bars were shown by `[data-sphinx-source-file]:hover + .sphinx-preview-insert-point button` rules, whose sibling combinator makes the browser check every mapped block on a content change, and every content patch took off, built and placed again the row and column handles of every table. The page now marks the one bar under the pointer (`data-sphinx-insert-hover`, one hit test per frame at the last pointer position) and the stylesheet shows the bar by that mark, with the shown states of the former rules; a table that a patch keeps keeps its handles and their layer, and its handles are written only when something moved. In Chromium on the generated review document, a content patch of one paragraph restyles 359 elements with edit mode on (1,840 before), a comment save 21 (24 before).

- Added (proposed): SwRS-MDOKFSTUDIO-BLOCK-290 (S1 the hovered block's bar is marked, S2 the mark follows a still pointer, S3 no pointer or edit mode off, S4 no sibling combinator after a `:hover`), SwRS-MDOKFSTUDIO-TABLE-127 (S1 kept and changed table, S2 removed table, S3 line added above, S4 nothing moved, nothing written, S5 a kept handle that holds the focus).
- Changed (proposed): SwRS-MDOKFSTUDIO-BLOCK-087 and SwRS-MDOKFSTUDIO-BLOCK-109 (verification notes: the rules select the hover mark), SwRS-MDOKFSTUDIO-REVIEW-223 (third known issue: the figures with edit mode on, and what is left).
- Markers moved with the code: SwRS-MDOKFSTUDIO-BLOCK-087, SwRS-MDOKFSTUDIO-BLOCK-102 and SwRS-MDOKFSTUDIO-LIFE-069 stay on `rebuildInsertPoints` (the former body of `refreshInsertPoints`); `refreshInsertPoints` and the stylesheet blocks carry SwRS-MDOKFSTUDIO-BLOCK-290.
- Sources: src/page/features/insertHover.ts, src/page/features/insertPoints.ts, src/page/features/editMode.ts, src/page/features/tableRowMove.ts, src/core/preview/styles/editModeStyles.ts, src/page/runtime.ts, src/page/features/pageRuntime.ts, src/page/features/pageRuntimeFeatures.ts.
- Tests: test/page/insertHoverInChromium.test.ts, test/page/runtimeTableHandlesKept.test.ts, test/page/commentRestyle.test.ts, test/core/preview/blockReq.requirements.test.ts, test/core/preview/previewStylesGutter.test.ts.

### CR-603: the page measures only the blocks near the viewport (SwRS-MDOKFSTUDIO-LIFE-119)

Reason: the page measured every mapped block (a rectangle, a visibility check and a computed style each) at the opening, on each settling pass and on each scroll, so the cost grew with the block count. The page now keeps the list of its mapped blocks, rebuilt only when a mapped block is added or removed or a mapping attribute is rewritten, and measures only the measured zone: the viewport and one viewport above and below it, plus the nearest visible mapped block on each side. A folded section and a closed disclosure are skipped without a read of each block. The reported line, the source scroll, the pin, the anchor navigation and the settling pass give what they gave when every block was measured.

- Added (proposed): SwRS-MDOKFSTUDIO-LIFE-119 S9 (a long page measures the blocks near the viewport).
- Changed (proposed): SwRS-MDOKFSTUDIO-LIFE-119 (S8 is retitled "The page anchors only on its own visible mapped blocks"; its verification note and two criteria no longer name `parseMappings`, which `src/page/features/blockLayout.ts` replaces).
- Markers moved with the code: SwRS-MDOKFSTUDIO-LIFE-119 and SwRS-MDOKFSTUDIO-REVIEW-257 (to `src/page/features/blockLayout.ts`).
- Sources: src/page/features/blockLayout.ts, src/page/features/scrollCore.ts, src/page/modules/shownContent.ts, src/page/features/pageRuntimeFeatures.ts, src/page/buildConstants.ts, scripts/page-bundle.mjs.
- Tests: test/page/runtimeBlockLayout.test.ts, test/page/longPageInChromium.test.ts, test/host-web/longPageInChromium.test.ts.

### CR-602: a comment action whose change is thread-only updates the shown page without a render (SwRS-MDOKFSTUDIO-REVIEW-257)

Reason: saving, replying to, resolving, moving, retargeting or deleting a review thread rendered the whole document again, and the page loaded or patched it. The host now recognises the edit of a reply, a resolve, a reopen or a delete of an in-file thread as thread-only (the page of the new text differs only by marker elements and source lines), and a create, a move into the document or a retarget as thread-only when the render of the text before and the render of the text after that the placement check already made differ only by the thread's two marker elements and the renumbered lines, and posts one update to the shown render with the line map and the threads, and renders as before when the page refuses, says nothing for 2 s, or the rule cannot show the equality. A stage with included files takes the update (their nodes carry the lines of their `{include}` directive, which the line map moves), and so does a stage whose diagnostics all sit above the first line the action changes or name no line; a diagnostic on or below it renders. A create on a whole list or a raw HTML block, a move that leaves the thread at the end of the document and an action on a thread of the comments file still render. A delete takes the marker lines of a thread placed on whole blocks, and of hand-written markers in a list item, when the neighbouring lines are plain paragraphs or headings at the same indentation. Where the update path is taken a save at 500 kB takes a median of 419.9 ms on the generated document; a create on a document governed by a `conf.py` that enables MyST extensions still renders, since the placement check renders with no `conf.py` (850.1 ms there); the held page of the text before saves one render on a save in a row.

- Added (proposed): SwRS-MDOKFSTUDIO-REVIEW-257 (S1 reply, resolve, reopen; S2 create, move, retarget; S3 delete; S4 same page as a render; S5 the cases that render; S6 the page cannot apply or confirm; S7 the next request is not stale).
- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-223 (S1: the create goes through the thread update; S2: one reply restyles at most 100 elements with every line attribute below it renumbered), SwRS-MDOKFSTUDIO-LIFE-039 (the exception for the thread-only change of a comment action), SwRS-MDOKFSTUDIO-REVIEW-224 (known issue: a thread-only change keeps the comment elements), SwRS-MDOKFSTUDIO-TRUST-065 (the `own-id` row names previewThreadChangeApplied and previewThreadChangeRefused).
- Sources: src/core/comments/threadOnlyChange.ts, src/core/comments/threadChangeUpdate.ts, src/core/comments/threadChangeLines.ts, src/core/comments/threadCreateChange.ts, src/core/comments/threadHtmlScan.ts, src/core/comments/inFilePlacement.ts, src/core/comments/inFileMove.ts, src/session/features/imageComments.ts, src/session/features/threadChanges.ts, src/page/features/threadChange.ts, src/core/protocol/hostToPage.ts, src/core/protocol/pageToHost.ts, src/session/pageMessages.ts, src/session/modeGate.ts.
- Tests: test/core/comments/threadOnlyChange.test.ts, test/core/comments/threadCreateChange.test.ts, test/page/threadCreateInChromium.test.ts, test/session/threadChangeSession.test.ts, test/page/threadChangeInChromium.test.ts, test/page/commentRestyle.test.ts, test/host-web/webStudio.test.ts, test/core/protocol/hostToPage.test.ts, test/core/protocol/pageToHost.test.ts, test/page/pageMessages.test.ts.

### CR-601: a keystroke on a large document parses its page once (SwRS-MDOKFSTUDIO-LIFE-069)

Reason: a render parsed the whole page up to three times (sanitiser, math, content security policy) and its plan twice more. The sanitiser now serialises the shell and the content apart, math is typeset in its tree, and the host records the page with a description (content bounds, shell key), so a plan of two described pages parses nothing.

- Changed (proposed): SwRS-MDOKFSTUDIO-LIFE-069 (verification note (a): a page is parsed once per render, the plan of described pages parses none, an undescribed page is analysed).
- Markers moved with the code: SwRS-MDOKFSTUDIO-LIFE-071, SwRS-MDOKFSTUDIO-THEME-043, SwRS-MDOKFSTUDIO-TRUST-022 and SwRS-MDOKFSTUDIO-MYST-024 (to `src/core/preview/pageDescription.ts` and the split math renderer).
- Sources: src/core/preview/pageDescription.ts, src/core/preview/pageParseCounter.ts, src/core/preview/contentPatch.ts, src/core/security/html-sanitizer.ts, src/core/render/mathRenderer.ts, src/session/webview.ts.
- Tests: test/core/preview/contentPatch.test.ts, test/host/lifeReq.requirements.test.ts, test/core/render/mathRenderer.test.ts.

### CR-610: the writing skill always writes radio groups with list markers (SwRS-MDOKFSTUDIO-CORE-073)

Reason: an agent wrote radio choices with no list marker, which Markdown merges into one paragraph, so the preview showed no radio and no warning. The skill now has a "Radio groups" section with one example and its common mistakes, and a definition-list example in `references/examples.md`.

- Changed (proposed): SwRS-MDOKFSTUDIO-CORE-073 (S1: definition lists, the radio group example, the list-marker rule, the pointer to `references/examples.md`; S2: the limit of `SKILL.md` is 179 lines).
- Sources: skills/writing-for-markdown-okf-schema-studio/SKILL.md, skills/writing-for-markdown-okf-schema-studio/references/examples.md.
- Tests: test/core/render/writingSkill.test.ts.

### CR-600: a large page is not reloaded in full for being slow to apply a patch (SwRS-MDOKFSTUDIO-LIFE-069, SwRS-MDOKFSTUDIO-LIFE-071)

Reason: a page that needed more than 2 s to apply a content patch was given the whole document again, which destroyed an editor opened meanwhile. The page now confirms the receipt of a patch before it works on it, and the host waits 2 s only for the delivery; a page inside an acknowledged patch has 30 s from the receipt to report ready or failed.

- Changed (proposed): SwRS-MDOKFSTUDIO-LIFE-069 (S5 renamed "Receipt and ready report after a patch": `previewContentPatchReceived` before any other work, `previewContentPatchFailed` when applying throws, neither for a refused patch), SwRS-MDOKFSTUDIO-LIFE-071 (S6 renamed "The wait of 2 seconds for a patch to reach the page": the 30 s apply guard, the chain rules, a failure report loads the full document at once).
- Sources: src/core/protocol/pageToHostMessages.ts, src/core/protocol/pageToHost.ts, src/page/features/contentPatch.ts, src/session/features/pageDocument.ts, src/session/features/pageLoadState.ts, src/session/pageMessages.ts.
- Tests: test/page/runtimeContentPatch.test.ts, test/core/protocol/pageToHost.test.ts, test/host/previewTiming.test.ts, test/host-web/webStudio.test.ts.

### CR-597: the package and the sample application of the embeddable Studio (StRS-MDOKFSTUDIO-LIFE-025, SwRS-MDOKFSTUDIO-LIFE-212 to SwRS-MDOKFSTUDIO-LIFE-217)

Reason: the embeddable Studio ships as one installable file on the GitHub release, and a sample Vite application proves it end to end in Chromium, under the desktop application's content policy and with no CORS header.

- Added (proposed): SwRS-MDOKFSTUDIO-LIFE-212 (the package loads only a thin entry before the first `createStudio`), SwRS-MDOKFSTUDIO-LIFE-213 (one chunk per engine, loaded on need and shared by instances), SwRS-MDOKFSTUDIO-LIFE-214 (no file loaded by URL; the build checks), SwRS-MDOKFSTUDIO-LIFE-215 (works under the content policy with no CORS; known issue: the schema validator compiles with `new Function`), SwRS-MDOKFSTUDIO-LIFE-216 (name, version, licences), SwRS-MDOKFSTUDIO-LIFE-217 (a changed API snapshot needs an "Embedding API" section in the notes of an untagged version).
- Markers: StRS-MDOKFSTUDIO-LIFE-025 is also accepted (`@accepts_req`, S1 to S4) at scenarios 4, 5, 7 and 11 of `test/embed/`, which `ACCEPTANCE_OUTSIDE_DIRS` of `scripts/check-marker-companions.mjs` now lists; the SwRS of the page and the host (LIFE-204, LIFE-205, LIFE-206, LIFE-207, LIFE-208, LIFE-209, LIFE-210, LIFE-211, CORE-102, CORE-104, TRUST-096, TRUST-100, TRUST-101, DIAG-144, MYST-103, REVIEW-256, BLOCK-287, BLOCK-289) are also tested at the scenario that checks each of them end to end.
- Sources: scripts/embed-package.mjs, src/host-web/index.ts, scripts/release_notes.py.
- Tests: test/embed/loading.test.ts, test/embed/rendering.test.ts, test/embed/editing.test.ts, test/embed/links.test.ts, test/embed/package.test.ts, test/build/embedPackageChecks.test.ts, test/build/test_release.py, test/build/checkMarkers.test.ts (the marker rule).

## 2026-12-11

### CR-596: the embeddable Studio, its web host and its public API (StRS-MDOKFSTUDIO-LIFE-025, SwRS-MDOKFSTUDIO-LIFE-204 to SwRS-MDOKFSTUDIO-LIFE-211, SwRS-MDOKFSTUDIO-TRUST-100, SwRS-MDOKFSTUDIO-TRUST-101, SwRS-MDOKFSTUDIO-BLOCK-289, SwRS-MDOKFSTUDIO-REVIEW-256, SwRS-MDOKFSTUDIO-CORE-102 to SwRS-MDOKFSTUDIO-CORE-104)

Reason: an application embeds the Studio in its own page with `createStudio`: its files, its text, three modes, a theme, links handed back to it, and the text given back through `onChange`. The web host runs the session over the application's files with no VS Code, no Node and no write to the application's files; the page lives in a sandboxed frame whose policy lists only the origins of the application's image addresses. The VS Code host and its page do not change.

- Added (proposed): StRS-MDOKFSTUDIO-LIFE-025 (embed the Studio in a web application: open, edit, report the change and undo; a text set during an edit; a mode changed at run time; dispose and a new Studio; accepted in a real Chromium, a bench exception to the end-to-end acceptance convention), SwRS-MDOKFSTUDIO-LIFE-204 (the entry loads nothing; `createStudio` shows the document; `onChange` per change; options refused with a TypeError), SwRS-MDOKFSTUDIO-LIFE-205 (`setText`: same text is a no-op, a new text is silent and clears the history, a text that reaches the block being edited is held with a notice, Reload applies it), SwRS-MDOKFSTUDIO-LIFE-206 (`refresh`, `setTheme`, `setMode`; an unknown value is refused), SwRS-MDOKFSTUDIO-LIFE-207 (`dispose` writes then removes, a failed flush rejects and keeps the instance, concurrent and later calls, a new Studio after a disposed one), SwRS-MDOKFSTUDIO-LIFE-208 (a followed link reaches `onOpen`), SwRS-MDOKFSTUDIO-LIFE-209 (the reader's choices in the browser storage, kept in memory when it refuses), SwRS-MDOKFSTUDIO-LIFE-210 (a key the Studio does not take is handed back; the save key flushes first), SwRS-MDOKFSTUDIO-LIFE-211 (one render worker shared by the Studios of a window, started on first use, a failure of it reaching every waiting Studio), SwRS-MDOKFSTUDIO-TRUST-100 (no path outside the root, no `.comments.json`, no write to the application's files), SwRS-MDOKFSTUDIO-TRUST-101 (a sandboxed frame, its own window only, a policy without self, unchecked messages dropped), SwRS-MDOKFSTUDIO-BLOCK-289 (the web document store: one undo step per batch, bounded history, undo and redo keys), SwRS-MDOKFSTUDIO-REVIEW-256 (the comment file is never read; the author), SwRS-MDOKFSTUDIO-CORE-102 (image addresses from the application, one retry, a new origin widens the policy), SwRS-MDOKFSTUDIO-CORE-103 (the workspace search is the application's `find`, else the folder of the document), SwRS-MDOKFSTUDIO-CORE-104 (the clipboard is the browser's).
- Changed (proposed): SwRS-MDOKFSTUDIO-TRUST-099 (S5 to S8: the page shows the host's dialogs, the keys handed back, an image that failed and its new address, the messages of the web UI).
- Derivation: the new SwRS derive from the new StRS LIFE-025 "Embed the Studio in a web application" and from existing StRS (LIFE-001, LIFE-005, LIFE-014, LIFE-022, TRUST-004, TRUST-006, BLOCK-025, REVIEW-003, CORE-001, CORE-002).
- Sources: src/host-web/index.ts, src/host-web/types.ts, src/host-web/webStudio.ts, src/host-web/webHost.ts, src/host-web/webFiles.ts, src/host-web/webDocumentStore.ts, src/host-web/webPanel.ts, src/host-web/webPreferences.ts, src/host-web/webUi.ts, src/host-web/webWorker.ts, src/host-web/textChanges.ts.
- Tests: test/host-web/entry.test.ts, test/host-web/webStudio.test.ts, test/host-web/webHost.test.ts, test/host-web/webFiles.test.ts, test/host-web/webDocumentStore.test.ts, test/host-web/webPanel.test.ts, test/host-web/webPreferences.test.ts, test/host-web/webUi.test.ts, test/host-web/webWorker.test.ts, test/host-web/studioInChromium.test.ts (the four scenarios of StRS-MDOKFSTUDIO-LIFE-025 in a real Chromium), test/host-web/hostBridgeInChromium.test.ts (links, an image asked again, keys, the clipboard, the preferences across a reload of the application's page).

### CR-596: the mode of a Studio, and the messages a host without VS Code exchanges with its page (SwRS-MDOKFSTUDIO-TRUST-098, SwRS-MDOKFSTUDIO-TRUST-099, SwRS-MDOKFSTUDIO-BLOCK-287, SwRS-MDOKFSTUDIO-BLOCK-288, SwRS-MDOKFSTUDIO-TOOLBAR-139)

Reason: a Studio embedded in a web page has three modes (read-write, limited, read-only), and its host offers notices, confirmations and a file picker in the page, not in VS Code windows. The session refuses what the mode does not allow, the page shows only what the mode allows, and a session can flush its own page. The VS Code host is always read-write and its page does not change.

- Added (proposed): SwRS-MDOKFSTUDIO-TRUST-098 (the mode gate: each page message type has a mode class; a message the mode refuses is answered with an answer the page already shows and applies nothing), SwRS-MDOKFSTUDIO-TRUST-099 (the notice, confirmation, picker, key and image-failure messages, each with a validator and a gate), SwRS-MDOKFSTUDIO-BLOCK-287 (no Edit button, no edit mode and no stored edit mode outside read-write; a mode message; a change of mode flushes first), SwRS-MDOKFSTUDIO-BLOCK-288 (the flush of one session, true or false within the flush bound), SwRS-MDOKFSTUDIO-TOOLBAR-139 (the controls a host hides).
- Sources: src/core/protocol/studioMode.ts, src/core/protocol/bootContext.ts, src/core/protocol/hostToPage.ts, src/core/protocol/pageToHost.ts, src/core/protocol/pageToHostMessages.ts, src/session/modeGate.ts, src/session/pageMessages.ts, src/session/studioController.ts, src/session/previewSession.ts, src/session/features/editWaits.ts, src/session/features/blockEdits.ts, src/session/workspaceChoices.ts, src/page/features/studioMode.ts, src/page/features/editMode.ts, src/page/features/blockSourceEditor.ts, src/page/runtime.ts.
- Tests: test/session/modeGate.test.ts, test/session/studioBoot.test.ts, test/core/protocol/studioMessages.test.ts, test/page/studioMode.test.ts, test/build/hostWebBoundary.test.ts (the layer rules of `src/host-web/`, no requirement marker: a build rule).

### CR-595: a standalone, self-contained editor page (SwRS-MDOKFSTUDIO-TRUST-096, SwRS-MDOKFSTUDIO-TRUST-097, SwRS-MDOKFSTUDIO-DIAG-144, SwRS-MDOKFSTUDIO-MYST-103, SwRS-MDOKFSTUDIO-THEME-057, SwRS-MDOKFSTUDIO-THEME-058)

Reason: a host with no VS Code and no file URL (a browser editor) needs the preview page as one text: the page the builder writes, with the runtime, the styles, the formulas' style sheet and the diagram engines as inline elements, in an `iframe sandbox="allow-scripts"` with a `srcdoc`. The VS Code page, its policy and its VSIX do not change.

- Added (proposed): SwRS-MDOKFSTUDIO-TRUST-096 (the standalone page: an inline-mode resolver gets placeholders instead of bundle URLs, a policy that names no host source, and a page assembled with escaped asset text), SwRS-MDOKFSTUDIO-TRUST-097 (the transport of a framed page: envelopes to the parent frame, the parent's messages only, the saved state in the page), SwRS-MDOKFSTUDIO-DIAG-144 (every engine draws in the opaque origin; a lacking engine leaves its figure as today; the draw.io storage stand-in), SwRS-MDOKFSTUDIO-MYST-103 (the formulas' style sheet with its fonts as `data:` URLs), SwRS-MDOKFSTUDIO-THEME-057 (a standalone page carries a light and a dark theme with a value for every theme token, in the colours of Default Light Modern and Default Dark Modern, picked by the host's theme kind), SwRS-MDOKFSTUDIO-THEME-058 (a `themeChanged` switches the page by one body class change with no reload; the shell key ignores the theme; a forced mode stays on top).
- Markers: SwRS-MDOKFSTUDIO-MYST-024 also in src/core/render/mathRenderer.ts (the style sheet may be an element placeholder).
- Sources: src/core/protocol/framePage.ts, src/page/frameTransport.ts, src/core/preview/standalonePage.ts, src/core/security/csp.ts, src/host-api/assetResolver.ts, src/session/webview.ts, src/session/webviewScripts.ts, src/page/modules/drawioPrologue.ts, scripts/embed-page-assets.mjs, src/core/preview/themeTokens.ts, src/core/preview/standaloneTheme.ts, src/core/preview/contentPatch.ts, src/page/features/themeMode.ts.
- Tests: test/session/standalonePage.test.ts, test/session/standaloneTheme.test.ts, test/core/preview/standaloneTheme.test.ts, test/page/themeMode.standalone.test.ts, test/page/frameTransport.test.ts, test/page/modules/drawioPrologue.test.ts, test/page/standaloneFrameInChromium.test.ts (the transport, the status page, a message of a sibling frame), test/page/standaloneEnginesInChromium.test.ts (one document per engine; only Mermaid and PlantUML allow the style violations), test/page/standaloneThemeInChromium.test.ts, test/security/package-contract.test.ts, test/build/visualScope.test.ts.

### CR-608: a code block keeps a right margin (SwRS-MDOKFSTUDIO-CODE-007, SwRS-MDOKFSTUDIO-LAYOUT-023, SwRS-MDOKFSTUDIO-TOOLBAR-010)

Reason: a long line ran into the right border of its block, at scroll start and at the end of the scroll. A code block now keeps 1em between its text and its right border; a line that ends within that margin scrolls, or widens the block in Auto width.

- Changed (proposed): SwRS-MDOKFSTUDIO-CODE-007 (normative text; S4 restated with the margin; S6 added; verification notes corrected: the exact-fit line is proved in a real Chromium page, not by a visual scenario or the stylesheet test).
- Changed (proposed): SwRS-MDOKFSTUDIO-LAYOUT-023 (normative text and S8: the code block widens until its longest line fits with its right margin).
- Changed (proposed): SwRS-MDOKFSTUDIO-TOOLBAR-010, S3 (in a code block the reveal margin is at least the 1em right margin).
- Sources: src/core/preview/styles/codeBlockStyles.ts, src/core/preview/styles/contentBlockStyles.ts, src/core/preview/styles/tableStyles.ts, src/core/preview/styles/incomingChangeStyles.ts, src/core/preview/styles/htmlBlockStyles.ts, src/core/directives/admonition.ts, src/page/modules/revealInline.ts.
- Tests: test/core/preview/codeBlockStyles.test.ts, test/page/codeBlockRightMargin.test.ts, test/page/codeBlockBreakout.test.ts, test/page/modules/findBar.test.ts, test/visual/codeBlockComfortScenarios.ts.

### CR-594: the core and the session build for the browser (SwRS-MDOKFSTUDIO-TRUST-002, SwRS-MDOKFSTUDIO-FMSCHEMA-019, SwRS-MDOKFSTUDIO-FMSCHEMA-023, SwRS-MDOKFSTUDIO-CORE-099)

Reason: a host with no disk and no `node:` module can run the preview session. Only the step list of `just check` changes in a requirement.

- Markers: SwRS-MDOKFSTUDIO-TRUST-002 also in src/node-services/nodeFileSystem.ts (the home folder and the case rule of the paths moved behind the `FileSystem` port); SwRS-MDOKFSTUDIO-FMSCHEMA-019 and 023 also in src/core/frontmatter/preloadedSchemaFiles.ts.
- Changed (proposed): SwRS-MDOKFSTUDIO-CORE-099, S5 (`check` has one more step, `check-browser`).
- Tests: test/build/test_check_runner.py, test/host-memory/browserRenderWorker.test.ts, test/host-memory/preloadedSchemas.test.ts, test/security/resource-policy.memory.test.ts.

### CR-598: how far a comment highlight or a copy can widen (SwRS-MDOKFSTUDIO-REVIEW-226, SwRS-MDOKFSTUDIO-BLOCK-273)

Reason: some sentences said a highlight or a copy widens less than it does. Wording only, no behaviour change.

- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-226, S2 (under a heading of a tight list item or in a definition list before display math, the highlight can take the whole top-level block; in a tab item with display math inside a note, the whole note).
- Changed (proposed): SwRS-MDOKFSTUDIO-BLOCK-273, S2 (in a definition list with display math after a first paragraph, a selection anywhere in that list can copy the whole list).

### CR-599: the package step refuses a VSIX entry that is not on the allowlist (StRS-MDOKFSTUDIO-TRUST-014, SwRS-MDOKFSTUDIO-TRUST-095)

Reason: `.vscodeignore` is a deny list, so a new file of the working tree shipped unless a line excluded it. The package step now checks every entry of the VSIX against `scripts/package-content-allowlist.txt`, next to the secret scan; a change that ships a new file adds its pattern there.

- SwRS-MDOKFSTUDIO-TRUST-095 is new; no other requirement changes.

### CR-593: the performance report and its tools are kept in the repository (SwRS-MDOKFSTUDIO-CORE-101, SwRS-MDOKFSTUDIO-TRUST-092)

Reason: the report of the performance study is reviewed and kept under docs/performance/, and must not be published on the site or shipped in the VSIX.

- StRS-MDOKFSTUDIO-CORE-008 is unchanged.
- Added (proposed): SwRS-MDOKFSTUDIO-CORE-101 (the site build renders no Markdown file of docs/performance/).
- Changed: SwRS-MDOKFSTUDIO-TRUST-092 S3 and S4 (.vscodeignore excludes docs/performance/**).
- The campaign command `just perf-campaign` and the generator of its documents are measurement tools, with no product behaviour and no requirement.
- Sources: test/site/siteClips.ts, test/site/buildSite.ts, .vscodeignore.
- Tests: test/site/siteClips.test.ts, test/security/package-contract.test.ts.

### CR-591: a reviewer moves, resizes, removes and adds the frames of an image comment (StRS-MDOKFSTUDIO-REVIEW-003, SwRS-MDOKFSTUDIO-REVIEW-252 to 255)

Reason: the frames of a saved image comment could not be corrected. With the popover of a thread open, grips move and resize its frames, a control removes one and a drag adds one; a thread on a whole picture takes frames, and a target that is not found is replaced. The host rewrites the target element of the thread block alone.

- StRS-MDOKFSTUDIO-REVIEW-003 is unchanged.
- Review: a frame stays inside a native size cut to two decimals (252); the remove control has no keyboard way (253#S3); a click without a movement on a picture that takes frames does nothing, a linked one still followed in preview mode (254#S5); the popover beside a low picture stays inside the window (217#S4).
- Review, last round: closing the popover drops the reason of a refused frame change (252#S3); a click on the thread's own highlight or outline on a linked picture is not followed (254#S5).
- Added (proposed): SwRS-MDOKFSTUDIO-REVIEW-252 (move and resize), 253 (remove), 254 (draw on an existing thread), 255 (the host write).
- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-021, 054, 217, 218, 228, 230, 243, 249 and 251.
- Test of CR-590 changed with SwRS-MDOKFSTUDIO-REVIEW-249#S7: it asserted that a drag draws nothing while a popover is open; such a drag now draws a frame of the open thread (254).
- Sources: src/core/comments/imageTarget.ts, src/core/comments/inFileFormat.ts, src/core/comments/shownPictures.ts, src/core/comments/inFileThreads.ts, src/core/comments/inFileSource.ts, src/core/protocol/pageToHost.ts, src/core/protocol/pageToHostMessages.ts, src/core/protocol/hostToPage.ts, src/session/features/imageComments.ts, src/session/features/comments.ts, src/session/features/documentComments.ts, src/page/modules/imageRetarget.ts, src/page/modules/imagePictures.ts, src/page/modules/imageDrawing.ts, src/page/modules/imageOverlay.ts, src/page/modules/commentPlan.ts, src/page/modules/commentPlacements.ts, src/page/modules/commentThreadData.ts, src/page/modules/commentThreads.ts, src/core/preview/styles/reviewCommentStyles.ts.
- Tests: test/core/comments/imageRetargetPlan.test.ts, test/core/protocol/pageToHost.test.ts, test/page/modules/imageRetarget.test.ts, test/page/imageFramesShownInChromium.test.ts, test/session/imageRetarget.test.ts, test/integration/realInput/imageFrames.ts, test/visual/imageFrameScenarios.ts.

### CR-590: a reviewer comments one or several frames drawn on an image (StRS-MDOKFSTUDIO-REVIEW-003, SwRS-MDOKFSTUDIO-REVIEW-245 to 251)

Reason: a comment could not point at a part of a picture. The reader drags frames on it, the image is never altered: the markers stand around the picture and a target element of the thread block names it and the frames in its native pixels.

- Approved requirement changed, with the owner's agreement recorded in the change's specification: StRS-MDOKFSTUDIO-REVIEW-003 (a reviewer comments frames drawn on an image).
- Added (proposed): SwRS-MDOKFSTUDIO-REVIEW-245 (the target element), 246 (which pictures take frames, wherever the picture stands; none on a picture that begins its line of a footnote), 247 (native pixels), 248 (finding the picture again), 249 (drawing and saving), 250 (the frames shown), 251 (a picture that is not found).
- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-021, 038, 049, 054, 218, 225, 226, 227, 228, 230, 233, 237 and 244.
- Sources: src/core/comments/imageTarget.ts, src/core/comments/shownPictures.ts, src/core/comments/inFileFormat.ts, src/core/comments/inFilePlacement.ts, src/core/comments/inFileSource.ts, src/core/comments/inFileThreads.ts, src/core/protocol/pageToHost.ts, src/core/protocol/pageToHostMessages.ts, src/core/protocol/hostToPage.ts, src/core/render/mystBlockTransforms.ts, src/core/render/mystRenderer.ts, src/core/export/exportContent.ts, src/page/modules/contentMorph.ts, src/page/modules/imagePictures.ts, src/page/modules/imageOverlay.ts, src/page/modules/imageDrawing.ts, src/page/modules/commentCompose.ts, src/page/modules/commentThreads.ts, src/page/modules/commentThreadData.ts, src/page/modules/commentPlan.ts, src/page/modules/commentPlacements.ts, src/page/modules/codeRetarget.ts, src/page/runtime.ts, src/session/features/imageComments.ts, src/session/features/documentComments.ts, src/session/features/comments.ts, src/core/preview/styles/reviewCommentStyles.ts, skills/review/scripts/comment.py.
- Tests: test/core/comments/imageTarget.test.ts, test/session/imageComments.test.ts, test/page/imageFramesInChromium.test.ts, test/page/imageFramesShownInChromium.test.ts, test/integration/realInput/imageFrames.ts, test/visual/capture_image_frame_checks.py, test/visual/imageFrameScenarios.ts, test/core/render/writingSkill.test.ts, test/build/test_review_skill.py, test/core/comments/reviewSkillReply.test.ts.

## 2026-12-10

### CR-589: a reviewer moves or sets the target of a comment on a code block (StRS-MDOKFSTUDIO-REVIEW-003, SwRS-MDOKFSTUDIO-REVIEW-241 to 244)

Reason: the passage a comment names could not be corrected, and a comment on a block whose passage was deleted had no way to name a new one. Grips move the ends of the highlight of the open thread, and "Set target" sets the target from a selection. The host rewrites the target element of the thread block alone.

- Approved requirement changed, with the owner's agreement recorded in the change's specification: StRS-MDOKFSTUDIO-REVIEW-003 (a reviewer moves the target of a code comment, or sets one).
- Added (proposed): SwRS-MDOKFSTUDIO-REVIEW-241 (the grips), 242 ("Set target"), 243 (the retarget message), 244 (the host write).
- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-054, 086, 152, 218, 228, 230 and 240.
- Round 2: the grips stand at the ends of the stored passage even under an earlier thread's highlight (241#S9); markers inside a note, a list or a quote around a code block give no grips (241#S6); the popover is hidden while a grip is dragged (241#S2).
- Round 3: hand-written markers in a tight list item or a raw `<details>` count as code held in a container (241#S6, 242#S3, 244); a refused "Set target" shows its reason after the selection collapsed (242#S8).
- Sources: src/page/modules/commentPlan.ts, src/page/modules/commentPlacements.ts, src/core/comments/inFileFormat.ts, src/core/comments/inFileThreads.ts, src/core/comments/inFileSource.ts, src/core/protocol/pageToHost.ts, src/core/protocol/pageToHostMessages.ts, src/core/protocol/hostToPage.ts, src/page/modules/codeRetarget.ts, src/page/modules/codeSelection.ts, src/page/modules/commentThreads.ts, src/page/modules/commentThreadData.ts, src/page/modules/commentCompose.ts, src/page/runtime.ts, src/session/pageMessages.ts, src/session/features/comments.ts, src/session/features/documentComments.ts, src/core/preview/styles/reviewCommentStyles.ts.
- Tests: test/core/comments/retargetPlan.test.ts, test/core/protocol/pageToHost.test.ts, test/page/modules/codeRetarget.test.ts, test/session/retargetComments.test.ts, test/integration/realInput/codeRetarget.ts, test/visual/scenarioDefinitions2.ts.

### CR-587: the review watcher streams changes to an agent with a monitor tool (SwRS-MDOKFSTUDIO-REVIEW-232, 234)

Reason: the owner asked that the review watcher work with the tools an agent has, and that a saved comment reach it sooner. No approved requirement changes and no StRS changes.

- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-232 (default delay 3 s; the `--stream` wait; new S5 and S6; S1 and S2 name the one-shot wait; S4 covers both waits), SwRS-MDOKFSTUDIO-REVIEW-234 (text, description and S1: the skill chooses the stream wait or the one-shot wait by the agent's tools, restarts an ended stream without `--fresh` and stops it on leaving).
- Sources: skills/review/scripts/watch.py, skills/review/SKILL.md.
- Tests: test/build/test_review_skill.py.

### CR-588: a reviewer comments on an exact passage inside a code block (StRS-MDOKFSTUDIO-REVIEW-003, SwRS-MDOKFSTUDIO-REVIEW-237 to 240)

Reason: a comment could not be started inside a code block. The code is never altered: the markers stand around the whole block and a target element of the thread block names the passage.

- Approved requirement changed, with the owner's agreement recorded in the change's specification: StRS-MDOKFSTUDIO-REVIEW-003 (a selection inside one code block comments on that exact passage).
- Added (proposed): SwRS-MDOKFSTUDIO-REVIEW-237 (the target element), 238 (finding the passage again), 239 (the highlight), 240 (a passage that is not found).
- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-021, 038, 049, 054, 225, 226, 227, 228 and 233.
- Sources: src/core/comments/codeTarget.ts, src/core/comments/shownCode.ts, src/core/comments/inFileFormat.ts, src/core/comments/inFileThreads.ts, src/core/comments/inFileSource.ts, src/page/modules/codeSelection.ts, src/page/modules/commentCompose.ts, src/page/modules/commentPlan.ts, src/page/modules/commentThreads.ts, src/session/features/comments.ts, src/session/features/documentComments.ts, src/core/preview/styles/codeBlockStyles.ts, skills/review/scripts/comment.py.
- Tests: test/core/comments/codeTarget.test.ts, test/session/codeTargetComments.test.ts, test/page/modules/commentCodeTargets.test.ts, test/page/modules/commentCompose.test.ts, test/core/preview/codeBlockStyles.test.ts, test/integration/commentWrite.test.ts, test/core/render/writingSkill.test.ts, test/build/test_review_skill.py, test/core/comments/reviewSkillReply.test.ts.

### CR-586: a comment is placed exactly in more of the remaining cases (SwRS-MDOKFSTUDIO-REVIEW-226)

Reason: the owner asked to fix the comment placements that widened to the whole block where the fix stays simple and costs no performance, and to document the rest as known limits. No approved requirement changes.

- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-226, S2 (words of a footnote definition, of a tight list item over several lines, of a table without outer pipes or in a quote or an alert, of a paragraph before display math, of an indented heading and of a block whose last line ends in a literal backslash take inline markers, as do words of a paragraph or tight item that breaks a code span, `$…$` math or a role over two lines, or of a tight item that starts with an inline HTML tag; a shortcut web address link takes them outside its brackets; an `<img>` tag that closes a directive or an alert takes its end marker inside it, so the image no longer gets space under it right under an HTML comment, and the highlight in a tab item no longer takes the other tabs outside the known limits; the known limits, with the places where the highlight is wider or the thread shows a badge: a start at the first character of a paragraph or a list item after a footnote definition, raw HTML, a table, a rule, a target line, display math, a `%` comment, a link definition or a fenced code block, an `<img>` tag on its own line under a footnote definition or raw HTML or that closes a directive after such a block, a start in raw HTML inside a container, a tab item that holds display math or a footnote definition, a version note, a footnote definition right under another one or under body text and a line that starts like a numbered item; the limits that hold only for a passage selected on the page, not for a thread moved from a comments file) and S7 (where the end marker under an image renders). "Copy as Markdown" shares the alignment, the tight list item included: the same words are copied exactly. Two copy limits are documented in SwRS-MDOKFSTUDIO-BLOCK-273 (words under a heading that opens a tight list item, and a definition list that display math follows with no blank line). An indented code block that starts with `#` and a delimiter-like line that makes no table are read as before.
- Changed (proposed): SwRS-MDOKFSTUDIO-BLOCK-273, S2 (two known limits of the copy, with preview.rawCopy.balanceEdges off or on, which the previous release has too: a selection in the words under a heading that opens an item of a tight list copies the heading with its list marker, and a selection in the term or the first paragraph of a definition that display math follows with no blank line copies the whole definition list) and its verification notes (checked with probes, not by a test).
- Sources: src/core/comments/inFilePlacement.ts, src/core/mapping/rawCopy.ts, src/core/mapping/rawCopyAlignment.ts, src/core/mapping/rawCopyTree.ts, src/core/render/mystRawHtml.ts, src/core/syntax/blockQuoteRange.ts.
- Tests: test/core/comments/inFilePlacement.test.ts, test/core/mapping/rawCopy.test.ts, test/core/render/commentMarkers.test.ts, test/page/commentInContainerInChromium.test.ts.

## 2026-12-09

### CR-582: a very deeply nested context-tag block renders in linear time (SwRS-MDOKFSTUDIO-MYST-013)

Reason: the 20,000-level page-build test timed out in CI on main. The work grew with the square of the depth (the line of each HTML tag was counted from the start of its block) and the context-tag split parsed the whole block again at each of its 256 levels. No requirement text changes, no approved requirement changes.

- Same tree, rendered HTML, diagnostics and bounds. Sources: src/core/render/mystContextTags.ts, src/core/render/mystBoxLines.ts.
- Tests: test/core/render/contextTagSplit.test.ts (new, listed on MYST-013 and, for the alert in a context tag, CORE-012), test/core/render/htmlTagLines.test.ts (new, listed on BLOCK-014).

### CR-580: the Description column and the frontmatter properties keep their state across documents (SwRS-MDOKFSTUDIO-FMSCHEMA-092, FMSCHEMA-014, FMSCHEMA-090, LIFE-125)

Reason: the owner asked that hiding the Description column or folding the frontmatter properties hold while moving to another document in the same preview panel (owner decision: carry the state shown on screen, automatic expansions included; the stored Description choice changes only on a reader's press). No approved requirement changes.

- Added SwRS-MDOKFSTUDIO-FMSCHEMA-092 (proposed): the panel keeps the latest state of each control in memory and starts every page of the panel with it.
- Changed (proposed): SwRS-MDOKFSTUDIO-FMSCHEMA-014 (S3 stores on a press; S4 rows for the carried state and the narrow start; the known issue), SwRS-MDOKFSTUDIO-FMSCHEMA-090 (S3 rows: a page loaded in the panel starts in the carried state), SwRS-MDOKFSTUDIO-LIFE-125 (S3 and S4: the two new page-state fields). SwRS-MDOKFSTUDIO-LIFE-137 is deprecated: its field-type rule for the new fields sits in LIFE-125 S4.
- Changed (proposed, not approved): StRS-MDOKFSTUDIO-FMSCHEMA-001 (user need, intent, rationale and an option of path S1 gain the choices that hold across documents); its re-approval, if it is approved, goes to the owner.
- Sources: src/session/features/viewState.ts, src/session/features/rendering.ts, src/core/protocol/bootContext.ts, src/core/protocol/pageToHostMessages.ts, src/page/runtime.ts, src/page/features/pageInput.ts, src/page/features/lineMarker.ts.
- Tests: test/host/lifeReq.requirements.test.ts, test/page/runtimeScroll.test.ts, test/page/runtimeFrontmatterFields.test.ts, test/page/runtimeLineMarkerPlacement.test.ts, test/core/protocol/pageToHost.test.ts, test/integration/previewEditing.test.ts.

### CR-579: the side-by-side mode is kept when navigating between documents (StRS-MDOKFSTUDIO-REVIEW-018, SwRS-MDOKFSTUDIO-REVIEW-006, 008, 009, 236)

Reason: the owner reported that the Side-by-side mode switched itself off when following a link to another document. The choice now belongs to the preview panel and a page starts with it; each document is compared with its own last commit; a document with no comparison says so. No approved requirement changes (all are proposed).

- Added: SwRS-MDOKFSTUDIO-REVIEW-236 (the message "No comparison with the last commit is available for this document.", `role="status"`, shown while the mode is on for a baseline marked unavailable, removed with the mode, edit mode, an available baseline or a content replacement, never copied). StRS-MDOKFSTUDIO-REVIEW-018 gains the path S2 and the scenario "Keep the comparison while moving between documents".
- Changed (proposed): SwRS-MDOKFSTUDIO-REVIEW-008, the row "A page just loaded" of S1 changes intent by this request (a page loads in the panel's choice, off in a new panel), new S3 (the choice belongs to the panel) and S4 (moving between documents); SwRS-MDOKFSTUDIO-REVIEW-006, S2 posts `available: false` instead of a bare empty baseline, new S5 (one rendering per document) and S6 (an untrusted workspace or a document that is not a file posts an unavailable baseline, nothing read); SwRS-MDOKFSTUDIO-REVIEW-009, S3 and S4 take the boolean `available`.
- Sources: src/session/features/incomingChanges.ts, src/session/features/rendering.ts, src/session/features/pageLoadState.ts, src/core/protocol/hostToPage.ts, src/core/protocol/bootContext.ts, src/page/modules/sideBySide.ts, src/page/features/hostHandlers.ts, src/core/export/chromeMarks.ts, src/core/preview/styles/incomingChangeStyles.ts.
- Tests: test/session/reviewReqIncoming.requirements.test.ts, test/page/sideBySideCards.test.ts, test/page/runtimePageControls.test.ts, test/core/protocol/hostToPage.test.ts, test/core/preview/contentPatch.test.ts; the capture of the message (test/visual/capture_sbs_checks.py, scenarios review-annotations/v38-no-comparison-message-light-900 and v39-no-comparison-message-dark-900) passed; only the real-window move between two documents (test/integration, two new fixtures, which need to be committed and a real window) was not run locally, and runs in the on-demand real-window CI job.

### CR-581: following a frontmatter link while its resolution is pending (SwRS-MDOKFSTUDIO-FMSCHEMA-063, FMSCHEMA-073)

Reason: a click on a frontmatter link that was still pending did nothing, and a panel hidden then shown again kept its first-paint spinner. No approved requirement changes and no StRS changes.

- SwRS-MDOKFSTUDIO-FMSCHEMA-063: the description and S5 (first paint) now say the pending link is a keyboard-focusable link carrying the navigation request okf-link and the status pending, with its spinner and busy mark, in the colour of the surrounding text; added S9 (the pending link is an anchor that can be activated), S10 (a failed resolution leaves no pending link) and S11 (a reloaded page gets the resolved table again).
- SwRS-MDOKFSTUDIO-FMSCHEMA-073: added S6 (only the clicked link is resolved), S7 (a pending link is followed) and S8 (a result for a changed page or revision is never followed).
- Sources: src/core/preview/styles/propertiesStyles.ts (the pending link keeps the colour of its cell and shows no outline on a pointer focus).
- Tests: test/session/linkEnrichment.test.ts, test/session/links.test.ts, test/core/frontmatter/propertiesTable.test.ts, test/core/frontmatter/linkFiles.memory.test.ts, test/page/runtimeFrontmatterFields.test.ts, test/page/pendingLinkLookInChromium.test.ts (the look in Chromium), test/integration/realInput/pendingLink.ts (real clicks).

### CR-574: the review skill, an agent watches Markdown files and answers comments (StRS-MDOKFSTUDIO-REVIEW-019, SwRS-MDOKFSTUDIO-REVIEW-232 to 234, SwRS-MDOKFSTUDIO-CORE-074)

Reason: a second agent skill, `review`, runs a review loop between a writer and an agent on Markdown files: a watcher script wakes the agent on a change, a comment CLI replies in the Studio comment threads. No approved requirement changes.

- Added StRS-MDOKFSTUDIO-REVIEW-019 (proposed): a writer reviews a Markdown document with an agent through its comments.
- Added SwRS-MDOKFSTUDIO-REVIEW-232 (the watcher reports a quiet change with its diff, keeps the last report between waits), SwRS-MDOKFSTUDIO-REVIEW-233 (the comment CLI replies in a thread in the format Studio reads and leaves it open) and SwRS-MDOKFSTUDIO-REVIEW-234 (the skill declares its two forms and stays self-contained), all proposed.
- SwRS-MDOKFSTUDIO-CORE-074 now covers the two skills: its text and S1 name each skill folder, S2 gains the row for a second `SKILL.md` of the review skill.
- Verified: `test/build/test_review_skill.py`, `test/core/comments/reviewSkillReply.test.ts` and `test/build/test_plugin_manifests.py`.

### CR-575: splitting a Studio tab makes a source/Studio pair (StRS-MDOKFSTUDIO-LIFE-024, SwRS-MDOKFSTUDIO-LIFE-199 to 203)

Reason: the owner asked that splitting a Studio tab show the raw text beside Studio, with both panes scrolling together and following the Markdown document opened in either. Owner answer A-3: Open to the Side, Open With beside and `vscode.open` beside make the same pair as Split Editor, with no dedicated command and no heuristic; one pair per window.

- Added: StRS-MDOKFSTUDIO-LIFE-024; SwRS-MDOKFSTUDIO-LIFE-199 (a split makes the pair), 200 (both panes follow, in their roles), 201 (the Anchor button is the pair's link), 202 (the record and the restore after a reload), 203 (the end of the pair). All `proposed`.
- Changed (proposed, not approved): SwRS-MDOKFSTUDIO-TOOLBAR-120 (the button stays enabled in the Studio pane, new pair tooltips, scenario S12) and SwRS-MDOKFSTUDIO-LIFE-196 (a link from the Studio pane opens in that pane); StRS-MDOKFSTUDIO-LIFE-001, LIFE-010 and TOOLBAR-013 (one rationale line each).
- Sources: src/core/navigation/sourceStudioPair.ts, src/host-vscode/sourceStudioPair.ts, src/host-vscode/studioAsText.ts, src/host-vscode/activation.ts, src/host-vscode/studioTabs.ts, src/session/features/scrollSync.ts, src/page/features/anchorMode.ts.
- Tests: test/core/navigation/sourceStudioPair.test.ts, test/host/sourceStudioPair.test.ts, test/page/toolbarReq.runtime.requirements.test.ts, test/session/lifeReq.requirements.test.ts, test/security/package-contract.test.ts, test/integration/sourceStudioPair.test.ts, test/integration/realInput/sourceStudioPair.ts (real clicks), test/integration/reloadPair.ts (a real window reload).

### CR-577: bounded recursion and data expansion (SwRS-MDOKFSTUDIO-DIAG-121, DIAG-122, DIAG-125, MYST-013)

Reason: cyber findings 27c13972, 3cd47c3d, 806a4db8, f16d9587 and b27fc994: a deep SVG, a self-referencing chart spec, a self-naming chart data file and deeply nested context tags could hang or crash the preview. No approved requirement changes and no StRS changes.

- Added DIAG-121 S6, DIAG-122 S5, DIAG-125 S4 and MYST-013 S8 (cyber findings 27c13972, 3cd47c3d, 806a4db8, f16d9587, b27fc994).

### CR-570: the highlight of an anchored thread, block by block (SwRS-MDOKFSTUDIO-REVIEW-227)

Reason: an owner reported two threads with no visible highlight, one in a heading that starts with a number and one in a paragraph that opens with bold text. Both render and highlight correctly in Chromium on the current code, so the scenario now states what every block shows. No approved requirement changes and no StRS changes.

- SwRS-MDOKFSTUDIO-REVIEW-227 S1 gains a table of the blocks that hold markers (paragraph, heading, heading that starts with a number, paragraph that opens with bold text, list item, table cell, quote, definition term, note line, link text): the words between the markers are highlighted and pressing the highlight opens the thread.
- Verified: `test/page/commentHighlightBlocksInChromium.test.ts` and, for the unchanged rendered block and heading ID, `test/core/render/commentMarkers.test.ts`.

### CR-572: Mermaid diagrams are compact by default and clean in every theme (SwRS-MDOKFSTUDIO-DIAG-001, DIAG-005, DIAG-009)

Reason: a diagram drawn at Mermaid's own 16px and spacings was too big on screen, and its node text and edge labels sat off centre and in an offset frame. No StRS changes and no approved requirement is touched (the three SwRS are proposed).

- Changed: SwRS-MDOKFSTUDIO-DIAG-001: the normative text says the text reads at 14px (drawn at 20px, `MERMAID_FONT_SIZE`, and shown scaled by `MERMAID_DISPLAY_SCALE` 0.7) with compact spacings unless the diagram sets its own size; S4 names `MERMAID_FONT_SIZE` and a measure element with no paragraph margin; new S8 (compact by default, `:width:` changes the shown width only) and S9 (a size the author sets wins); a Known issue on the elk layout, which ignores node and rank spacing (the size comes from the display scale).
- Changed: SwRS-MDOKFSTUDIO-DIAG-005: S1 gains the edge label background (the page background) and the node shadow (`--studio-widget-shadow`); new S8 (node text centred, edge label whole on the page background, borders at most 1px, a lighter shadow, no `!important`).
- Changed: SwRS-MDOKFSTUDIO-DIAG-009: S2 says the key holds the spacings of the diagram types and the display scale.
- Sources: `src/core/render/mermaidFont.ts`, `src/page/modules/mermaidDisplaySize.ts`, `src/core/preview/styles/contentBlockStyles.ts`, `src/page/modules/mermaidPreview.ts`, `mermaidAuthorSize.ts`, `mermaidCache.ts`, `mermaidTheme.ts`.
- Tests: `test/page/mermaidCompact.test.ts` (headless Chromium), `test/page/modules/mermaidPreviewEntry.test.ts`, `mermaidAuthorSize.test.ts`, `mermaidDisplaySize.test.ts`, `mermaidCache.test.ts`, `mermaidTheme.test.ts`, `test/core/preview/previewStyles.test.ts`, visual scenarios diagrams v39 to v42.
- Verified: `just requirements-update`, `just requirements-lint`.

### CR-573: Auto width widens a linked image and a paragraph of several images (SwRS-MDOKFSTUDIO-LAYOUT-023)

Reason: in Auto, a linked image alone in a paragraph stayed in the column, and a paragraph of several images was measured from its first image only (a Known issue of LAYOUT-023). Both now widen like a lone image: a top-level paragraph that holds no text and only images, each one bare or alone in a link, widens to its widest image within the limits a single image already has. No StRS changes (StRS-MDOKFSTUDIO-LAYOUT-003 already asks for wide elements to break out).

- Changed: SwRS-MDOKFSTUDIO-LAYOUT-023: normative text and description (the image paragraph), new scenario S10 (Image paragraphs), a row of S9 (a linked image inside a block quote), the first Known issue removed, Criteria and Methods of the verification notes.
- Sources: src/page/modules/widthMode.ts (`imagesOf`, `wrapperOf`, `sizedElements`, `imageWidth`, `measureWide`).
- Tests: test/page/widthModeScenarios.test.ts, test/page/runtimePageControls.test.ts, test/page/imageParagraphBreakout.test.ts, test/page/widthVerdictsInChromium.test.ts.
- Verified: `just requirements-update`, `just requirements-lint`, `just check-markers`.

### CR-571: a comment on a title starts after the `#` marks, old markers repaired on save (SwRS-MDOKFSTUDIO-REVIEW-226, REVIEW-235)

Reason: a comment on a whole ATX heading put its start marker at the end of the previous line, so the highlight captured that line. No StRS changes.

- Changed SwRS-MDOKFSTUDIO-REVIEW-226 (S1, S2): a passage starting at the first character of an ATX heading's text takes its start marker after the `#` marks and the space; setext headings keep the old rule.
- Added SwRS-MDOKFSTUDIO-REVIEW-235 (proposed), derived from StRS-MDOKFSTUDIO-REVIEW-015: on save, a start marker already written at the end of the line before a heading moves after the heading's `#` marks, as part of the save; only that misplaced marker moves; it follows the show-comments setting and runs in an untrusted workspace.
- Verified: `test/core/comments/inFilePlacement.test.ts`, `test/core/comments/inFileRepair.test.ts`, `test/session/commentRepairOnSave.test.ts` and `test/page/commentInContainerInChromium.test.ts`. `test/integration/commentWrite.test.ts` is written but was not run in a real VS Code window.

### CR-576: guard rail, an attribute value cannot move or remove the preview policy (SwRS-MDOKFSTUDIO-TRUST-012)

Reason: cyber finding c7a4533f (CWE-79, HIGH) reported that `injectContentSecurityPolicy` finds the end of the head tag and of a policy meta with the first `>`. The vectors are unreachable through the shipped pipeline: the renderer drops a raw head or meta and the serializer escapes `>` in attribute values.

- Added scenario S6 to SwRS-MDOKFSTUDIO-TRUST-012 as a test-only guard rail (cyber finding c7a4533f). The normative text is unchanged; `injectContentSecurityPolicy` is unchanged (a tree path was measured at +135% on a large page and dropped by the owner).
- Verified: `test/security/trustReq.pageBuild.requirements.test.ts` (two cases on the shipped pipeline, passing on the base code).

### CR-578: the file-access and URL bypasses of cyber group 1 (TRUST-011, LIFE-059, TOOLBAR-136, DIAG-084, DIAG-088, FMSCHEMA-023, FMSCHEMA-024)

Reason: the cyber scan found text and URLs that reach the preview page, the exported file, a schema reference or the PlantUML JAR by a form the earlier checks did not see. No approved requirement changes; each new scenario states a refusal the product already promised.

- SwRS-MDOKFSTUDIO-TRUST-011 gains S3 and a normative sentence: the document text, an attribute holding markup, a comment holding `-->`, an end tag as text and a diagnostic holding `$'` stay where they were put in the page, once.
- SwRS-MDOKFSTUDIO-LIFE-059 gains S7 (the status messages of the preview keep their place, whatever they hold).
- SwRS-MDOKFSTUDIO-TOOLBAR-136 gains S4: a disguised script URL (a tab, a control character, an SVG `set` or `animate`) does not reach the exported file.
- SwRS-MDOKFSTUDIO-DIAG-084 also refuses a diagram with more than 8 MiB of included text to scan (a file read again counts again), and a file that uses a word before defining it is scanned again on the next include.
- SwRS-MDOKFSTUDIO-DIAG-084 gains S9 (an escaping read hidden behind a comment, a line continuation, a lone CR, a `!define`, a `#` in a folder name, `%load_json`, `!theme ... from` or `<img:>`), S10 (an include tree the check cannot read whole) and S11 (the JAR for a file outside a workspace folder), and its normative text and description follow.
- SwRS-MDOKFSTUDIO-DIAG-088 (superseded by DIAG-084) notes the restricted-reads exception: a relative jarPath is refused.
- SwRS-MDOKFSTUDIO-FMSCHEMA-023 gains S11 (a reference that leaves the schema folder is not read, with one warning).
- Removed the known issue "a reference such as `../../x.yaml` is read even when it leaves the schema folder" from SwRS-MDOKFSTUDIO-FMSCHEMA-023 and SwRS-MDOKFSTUDIO-FMSCHEMA-024.
- Verified: `test/security/trustReq.pageBuild.requirements.test.ts`, `test/core/preview/previewStatus.test.ts`, `test/core/export/htmlExport.test.ts`, `test/core/render/plantUmlJarIncludes.test.ts`, `test/core/render/plantUmlRenderer.test.ts`, `test/core/render/plantUmlEngine.test.ts`, `test/core/frontmatter/schemaRefBoundary.test.ts` and `test/node-services/schemaFiles.test.ts`.

## 2026-12-08

### gitleaks on the committed files and the packaged extension

Reason: the security scan now runs the official gitleaks binary, beside the package step's own scan.

- Added SwRS-MDOKFSTUDIO-TRUST-094 (proposed), derived from StRS-MDOKFSTUDIO-TRUST-014: the pinned
  gitleaks on the committed files and the unpacked VSIX, the allowances of `.gitleaks.toml` and the
  refusal of a download that differs from the pin.
- SwRS-MDOKFSTUDIO-TRUST-093 is unchanged.
- Verified: `test/build/test_gitleaks_binary.py`, `test/build/test_gitleaks_pin.py` and
  `test/build/test_security_scan_summary.py`.

## 2026-12-07

### CR-560: the Chromium test of the key scroll proves its window from the order of the events (SwRS-MDOKFSTUDIO-LIFE-119, LIFE-108)

Reason: CI run 46893033237 failed with the page behaving correctly. The key, its scroll and the settling pass all came before the test's 400 ms hold of the main thread started, and the test's proof was tied to that hold. No approved requirement changes and no StRS changes.

- Changed: tests and verification notes only, for SwRS-MDOKFSTUDIO-LIFE-119 (Method and one Known issue sentence) and SwRS-MDOKFSTUDIO-LIFE-108 (Method). No normative text, scenario or product code changed.
- Test: `test/page/readerScrollInChromium.test.ts` proves the window by the order of the probe's events (a unit case holds the trace of the failed run) and repeats a run that misses it, up to 3 attempts; what the page must do is checked once, on the run that hit the window.
- Verified (Windows, Chromium): 20 of 20 passes on the head and 20 of 20 under CPU load (16 busy processes), every run on its first attempt and with the key after the start of the hold; 10 of 10 failures with `src/` of `863355ee^`, each on the first attempt, at "the page rests at the browser's position". No local run missed the window, so the case of the failed CI run is proven by the unit case only.

### CR-553: the reverse-migration window repeated on demand (SwRS-MDOKFSTUDIO-LIFE-195)

Reason: the real-window test of the reverse migration failed once with no code change (CI run 47306965721): it could read the `.code-workspace` file in the middle of a save. It now waits for the state VS Code reports before it reads the files, and is repeated on demand in the stress job. No behaviour, normative text or scenario changes; no approved requirement is touched and no StRS changes.

- Changed (verification notes): SwRS-MDOKFSTUDIO-LIFE-195 names the readiness wait of the real-window test, the on-demand stress repetition and the failure diagnostics.
- Verified: `just requirements-update`, `just requirements-lint`, `just check-markers`.

### checkbox-toggle waits for the page (CR-564)

Reason: the real-window step waited for the host's render only, and failed in CI run 47280337900 on a page that had not started its runtime 10 s later. Test-only change: no normative text, scenario or lifecycle changes, no approved requirement is touched and no StRS changes.

- Changed: SwRS-MDOKFSTUDIO-BLOCK-058: the Known issue on the `checkbox-toggle` hangs (CI runs 44651927198 and 44694304978) is closed and a verification Method states the wait of the step, what its earlier failures showed and what is not known (which Playwright call hung, why the page of run 47280337900 loaded slowly).
- Sources: none (test-only change).
- Tests: test/integration/checkboxToggle.test.ts, test/build/checkboxToggleRenderWait.test.ts.
- Verified: `just requirements-update`, `just requirements-lint`.

## 2026-12-06

### CR-519: the Performance page of the site (SwRS-MDOKFSTUDIO-CORE-100, CORE-076, CORE-086)

Reason: the published site shows the performance KPI scores of the latest heavy run. No approved requirement is touched and no StRS changes.

- SwRS-MDOKFSTUDIO-CORE-100 (new, `proposed`, derives from StRS-MDOKFSTUDIO-CORE-008): the page `performance.html`, built from `perf/kpi.json` of the reports: the scores of a heavy run (S1), no performance run (S2), a KPI over its maximum (S3) and a report the page cannot read (S4), a KPI listed twice included.
- Changed (text): SwRS-MDOKFSTUDIO-CORE-076: a run is reused for the Pages site only with a green `perf` job and its `e2e-perf` artifact, and `report` merges the performance stage (normative text, S3, S6, S14, verification notes).
- Changed (text): SwRS-MDOKFSTUDIO-CORE-086 names eight links in the site header, Performance between Videos and Requirements: description, normative text, S1 and S2. The scenario titles do not change.
- Verified: `just requirements-update`, `just requirements-lint`, `just check-markers`.

### The block edit controller split under the line ceiling, no behaviour change (CR-556)

Reason: `src/session/features/blockEdits.ts` sat 4 lines under the 800-line limit of `src/`; it is split by responsibility (the edit state in `blockEditState.ts`, the waits around the page's editors in `editWaits.ts`), and the host runs the same code. No requirement changes: the markers moved with the code, no normative text, scenario or lifecycle changed, no approved requirement is touched and no StRS changes.

- Moved: SwRS-MDOKFSTUDIO-LIFE-173 (`saveDocument`) and SwRS-MDOKFSTUDIO-TRUST-005 (`flushPageEdits`) take their markers from `blockEdits.ts` to `src/session/features/editWaits.ts`.
- Code: src/session/features/blockEdits.ts, src/session/features/blockEditState.ts, src/session/features/editWaits.ts.
- Verified: `just requirements-update`, `just requirements-lint`.

### The three style sheets at the 800-line ceiling split, output unchanged (CR-555)

Reason: `editModeStyles.ts`, `editPaletteStyles.ts` and `commentStyles.ts` sat at or 3 lines under the 800-line limit of `src/`; each is split by responsibility into sibling modules of `src/core/preview/styles/`, and the stylesheet the webview receives is byte for byte the same (SHA-256 and length of `PREVIEW_THEME_CSS`, `EDIT_MODE_CSS`, `EDIT_PALETTE_CSS` and `COMMENT_CSS` equal before and after). No requirement changes: the markers moved with the code, no normative text, scenario or lifecycle changed, no approved requirement is touched and no StRS changes.

- Moved: `tableEditStyles.ts` (SwRS-MDOKFSTUDIO-TABLE-006, TABLE-048, TABLE-064), `incomingChangeStyles.ts` (REVIEW-220, REVIEW-221, REVIEW-222) and `reviewCommentStyles.ts` (REVIEW-002, REVIEW-028) take their markers from `editModeStyles.ts` and `commentStyles.ts`; in `editPaletteStyles.ts`, PALETTE-021 moved to the pill bar part and PALETTE-252 to the `/` menu part; `palettePickerStyles.ts` and `palettePanelStyles.ts` carry no marker.
- Prose: the Method of TABLE-006 and the Criteria of TABLE-048 name `tableEditStyles.ts` for the rules that moved.
- Verified: `just requirements-update`, `just requirements-lint`.

### CR-518: the performance KPI job (SwRS-MDOKFSTUDIO-REVIEW-231, CORE-076 S14)

- SwRS-MDOKFSTUDIO-REVIEW-231 (new, `proposed`): selection and comment creation on the issue 547
  document stay under their maximums on the CI runner: 40 ms for the selection and 1170 ms for the
  comment creation, each twice the pooled median of three calibration runs (47680158592,
  47680166332, 47680174332), rounded up to 10 ms.
- SwRS-MDOKFSTUDIO-CORE-076: the heavy jobs now include `perf` (S1, S4, S5, S10), and the new S14 states
  the job, `just ci-perf`, the `--perf-only --launch` arguments and the separate report folder. The
  one-off `perf-547` job and `ci-perf-547` target are replaced. No approved requirement is touched.

### The CI visual stage in four parts (CR-549)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-CORE-076: the visual campaign runs in four parts, in the jobs `visual`, `visual-2`, `visual-3` and `visual-4`, each a run of consecutive e2e groups split by measured duration (run 47632307349), and `report` merges the four manifests; S2, S3, S4 and S12 name the four jobs and artifacts, the scope and `checks` rows name five jobs, and S6 requires a live artifact of every part, so a run made before this change (two visual artifacts) does not qualify and the suite runs. The normative statement is unchanged. Reason: CR-549, the two visual jobs were the critical path of every pull request in the visual scope. This extends the CR-515 entry below. No approved requirement is touched and no StRS changes.
- Code: test/visual/capture.py (`VISUAL_PARTS`), test/visual/merge_parts.py (`PARTS`), scripts/select_e2e_run.py (`STAGE_ARTIFACTS`).
- Tests: test/build/test_visual_parts.py, test/build/test_workflows.py, test/build/test_visual_scope.py, test/build/test_select_e2e_run.py

### A new push to a pull request cancels its older CI run

Reason: Every push to a pull request left the run of the previous head running for a result nobody reads. SwRS-MDOKFSTUDIO-CORE-076 is `proposed`; no approved requirement is touched and no StRS changes.

- Added: SwRS-MDOKFSTUDIO-CORE-076 scenario S13 (boundary) "Superseded pull request runs" and one sentence of its normative text: the workflow-level `concurrency` block of `ci.yml` puts a pull request run in the group `ci-pr-<number>` and cancels the older run of it; a push to `main`, a dispatch and their re-runs each run in the group `ci-run-<run id>` and are never cancelled or queued. Known limit named in the scenario: re-running a superseded head's run cancels the newest head's run if it is still in progress.
- Verified: `test/build/test_ci_concurrency.py` (`@tests_req SwRS-MDOKFSTUDIO-CORE-076#S13`), seen failing on `ci.yml` without the block and passing with it; `just requirements-update` and `just requirements-lint`.

### CR-550: the heavy integration job in three parts

- SwRS-MDOKFSTUDIO-CORE-076 (`proposed`; scenario S12): `integration` runs as three parts (`integration (1)`
  and `(2)` the two trusted launches, `(3)` every other launch); the report refuses a run made with two
  parts and a run without a green part 3; the stress step has its own 25-minute timeout and a hang dump;
  a run that ends names the handles that still held the runner and exits; a launch whose VS Code process
  is gone fails at once as `LAUNCH LOST`, and every failure of the reload campaign names its last step;
  each real-input scenario logs one `passed:` or `failed:` line. No approved requirement is touched.

## 2026-12-04

### CR-545 round 8: an image that ends a directive widens again

- SwRS-MDOKFSTUDIO-REVIEW-226: an end on an `<img>` tag that makes an HTML block of its own and ends
  a directive or a GitHub alert goes after the whole top-level block again: a marker element there
  added space under the image. Named two limits also on the main branch (a table in a later indented
  part of a footnote or definition list; a paragraph, heading or list item whose last line ends in a
  literal backslash). No approved requirement is touched (REVIEW-226 is `proposed`).

### CR-545 round 7: three more places back to the behaviour of main

- SwRS-MDOKFSTUDIO-REVIEW-226: in a backtick-fenced directive, an end in text that only the further
  reading of images finds widens again; a URL in the text of a link is words; the image-line rule of
  such a directive applies only to an image that is a paragraph of its own. Wording of the display
  math exception made exact, and the target-line limit named. No approved requirement is touched
  (REVIEW-226 is `proposed`).

### CR-545 cut short

- SwRS-MDOKFSTUDIO-REVIEW-226: removed the later-paragraph, table, footnote, tight-item and
  list-table backslash readings (back to the behaviour of main, now known limits); kept the image and
  URL rules; added the backtick-fenced directive narrowing around images and URLs.

### A line-break backslash stays unshown, and the containers that widen a list table (CR-545, review of round 2)

Reason: CR-545, the review of round 2: the reading of a literal backslash added there took a hard-break backslash for a backslash that the next line shows (in a code span, bold text, link text or after a quote prefix), so a comment there widened and Copy as Markdown lost its source; and the list of containers where a `list-table` widens left some out. No approved requirement is touched (REVIEW-226 is `proposed`).

- Changed (code only): the alignment of rendered text with its source, shared with Copy as Markdown (SwRS-MDOKFSTUDIO-BLOCK-273), reads a line-ending backslash as shown only where its line ends its text and the element does not align with it unshown.
- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: the known limit of a `list-table` in a container names the dropdown and the version notes too, and excepts a table that a tab item holds inside an admonition or a dropdown (S2). The behaviour of those containers is unchanged.
- Verified: test/core/comments/inFilePlacement.test.ts, test/core/mapping/rawCopy.test.ts; `just requirements-update`.

### An `<img>` cell, a glued web address, a later heading and a literal backslash (CR-545, review of round 1)

Reason: CR-545, the review of round 1: an `<img>` alone in a `list-table` cell widened to the whole table, a `list-table` row ending in a literal backslash widened a comment in any cell, a selected web address glued to text highlighted that text too, and a comment on a heading of a later footnote paragraph took the whole definition. No approved requirement is touched (REVIEW-226 is `proposed`).

- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: an `<img>` alone in a `list-table` cell takes its markers just outside it, as one that is a block of its own elsewhere (S2); words of a heading in a later indented paragraph of a footnote or definition list take markers around the selection (S1); in a `list-table` with a row that ends in a literal backslash, the words of the other cells take inline markers, where on `main` every comment in that table took all of it (S1, S2).
- Changed (code only): a paragraph made of an `<img>` tag keeps its own source line in a list item of an alert; the alignment of rendered text with its source, which Copy as Markdown shares (SwRS-MDOKFSTUDIO-BLOCK-273), maps a literal backslash shown at the end of a line and a heading indented by four spaces or more.
- Known limits, each named with its source text: a web address glued to the text before it takes in its underscores, or the whole word (S1); an end on a literal backslash widens (S2); an end in a `list-table` inside a note, another admonition, a quote or an alert widens, as it already did on `main` (S2).
- Verified: test/core/comments/inFilePlacement.test.ts, test/core/mapping/rawCopy.test.ts, test/page/commentInContainerInChromium.test.ts; `just requirements-update`.

### Later indented paragraphs and an `<img>` block of its own take exact markers (CR-545)

Reason: CR-545, rulings of the Chief of Staff on CR-543's merged hand-back: plain words in a later four-space paragraph of a footnote or definition list, and an `<img>` tag that is an HTML block of its own, were widened to the whole block. No approved requirement is touched (REVIEW-226 is `proposed`).

- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: plain words of such a later paragraph take markers around exactly the selection (S1); an end on an `<img>` tag that is an HTML block of its own takes its marker just outside the tag, two such tags shown in one paragraph included (S2).
- Known limits, each named with its source text: a plain reader shows the markers of a later indented paragraph; a start at its first character after a one-token footnote definition widens (S1); an end on an image, a URL or an `<img>` tag there widens; a one-token footnote definition followed only by a title widens, as the one-token definition; words or the image of a tag line with words under it widen; the block and cell editors show the markers (S2, S7). The literal-backslash limit names its source text (S1).
- Supersedes, in the CR-543 entry below: the `<img>` tag that is an HTML block of its own is no longer a limit.
- Verified: test/core/comments/inFilePlacement.test.ts, test/core/render/commentMarkers.test.ts, test/page/commentInContainerInChromium.test.ts; `just requirements-update`.

### Words under a raw HTML tag line, bracketed words after `!` and the remaining limits (CR-543)

Reason: CR-543, review of round 10 and ruling O-108: words under an `<img>` line took markers the page dropped, and some limits were missing or stated too widely. No approved requirement is touched (REVIEW-226 is `proposed`).

- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: an end in words under a tag line that opens a block of raw HTML widens to the top-level block where the page would drop its inline marker; `![label]` with no such reference defined is text and takes markers around the selected words (S2).
- Known limit (ruling O-108), named with its source text in S2: an image or a URL in a later paragraph of a footnote or definition list indented four spaces or more widens to its top-level block.
- Also widening in that state of the code: plain words in such a later paragraph (S2), and a footnote definition that a plain reader reads as a link reference definition with a title, such as `[^1]: See (accessed today)` (S1); the CR-545 entry above settles both.
- Verified: test/core/comments/inFilePlacement.test.ts, test/page/commentInContainerInChromium.test.ts; `just requirements-update`.

### A comment that ends in an image or a URL stays around it (CR-543)

Reason: CR-543, order O-105: a passage that ended in an image's alternative text or an autolink was widened to the whole block, table or list; ruling 2 of the specification (a marker just outside the whole construct) now covers them. No approved requirement is touched (REVIEW-226 is `proposed`).

- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: an end in an image, an autolink, a bare or `www.` URL, an email autolink or an inline `<img>` tag takes its marker just outside it, never inside, and the highlight covers it (description, S2); an image under a highlight is framed and opens the thread (S2); a link destination, an HTML tag other than `<img>` and an offset that is not found still widen to the top-level block (S2).
- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: the same holds after other markup of the block (a link, another image, a `<br>`, a character reference, a hard break), for an image label, title or `<img>` tag over several lines, an uppercase `<IMG>`, and a URL before a hard break, a code span, a role, math or a footnote reference, or inside underscore emphasis; a table whose cell holds an image takes inline markers around the words of any cell (S2).
- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: words of a footnote definition, of a later line of a tight list item, of a table without outer pipes or in a quote, and of the label of a diagram image in a sentence take inline markers (S1, S2); the two table forms also map in Copy as Markdown (SwRS-MDOKFSTUDIO-BLOCK-273). A passage that starts at the first character of a footnote definition also highlights what the page shows between the line before it and the footnotes (known limit, S1).
- Known limits (order O-107), named with their source text and extent in S2: a footnote definition whose whole text is one token with no space (`[^1]: ![alt](a.png)`), and an `<img>` tag that is an HTML block of its own (`> <img src="a.png" alt="alt">`); each widens to its top-level block, a surrounding quote, note, alert or loose list included.
- Changed (code only): the comment placement and the alignment of rendered text with its source, which Copy as Markdown also uses, share one reading of an image and its destination, nested brackets, parentheses in the address and `>` inside an `<img>` attribute included (the edge balancing of a raw copy still reads images its own way); the HTML export drops the button role of a framed image with its highlight; Auto width does not measure a table again for the highlight of its image, and a framed image alone in its paragraph stays a centred figure.
- Verified: test/core/comments/inFilePlacement.test.ts, test/core/render/commentMarkers.test.ts, test/core/mapping/rawCopy.test.ts, test/core/export/htmlExport.test.ts, test/page/modules/commentDocumentThreads.test.ts, test/page/commentInContainerInChromium.test.ts (selections made and posted by the page), test/page/widthVerdictsInChromium.test.ts; `just requirements-update`.

### Comment markers inside tables, lists and admonitions (CR-543, Amendment 1)

Reason: CR-543, Amendment 1: a comment on words of a table cell, a list item or an admonition was widened to the whole table or block. The markers now go around the selected words there too, and the highlight covers exactly them. No approved requirement is touched (REVIEW-226 and REVIEW-049 are `proposed`, PALETTE-114 is unchanged).

- Changed: SwRS-MDOKFSTUDIO-REVIEW-226: inline markers in pipe table cells, `list-table` cells, list items and admonition lines (S1); a start at the first character of a line ends the line of text before, or takes a line of its own (S1); the highlight leaves out the line break and generated titles (S1); a figure, a `csv-table` and diagram directives stay whole, and inside a directive fenced with backticks the markers stay inline, which a reader without MyST shows as code (S2, known limit); the plain reader is markdown-it's default preset with HTML on, a marker line inside a list item renders no empty paragraph, and markers inside an HTML `<table>` give no highlight (S4, known limit); a selection inside one table posts its ends (S6).
- Changed: SwRS-MDOKFSTUDIO-REVIEW-226 (review of round 4): a start after a line that ends in a hard break goes before its trailing spaces or backslash, and after a literal backslash the highlight also takes it (S1, known limit); per the Chief of Staff's rulings, an end inside a code span, a role or inline math goes just outside the whole construct, which the highlight covers, in every container (S2), an end in an image's alternative text or an autolink still widens to its top-level block (S2, known limit), and inline markers in a directive fenced with backticks are a confirmed known limit (S4).
- Changed: SwRS-MDOKFSTUDIO-REVIEW-226 (review of round 5): a code span, a role or inline math that wraps over several lines of a paragraph, a list item, a quote or an admonition also takes its marker just outside the whole construct, instead of widening to the top-level block (S2).
- Changed: SwRS-MDOKFSTUDIO-REVIEW-049: a selection inside one table posts its two ends like any block (description, S4).
- Verified: test/core/comments/inFilePlacement.test.ts, test/page/modules/commentCompose.test.ts, test/page/modules/markdownTable.test.ts, test/page/commentInContainerInChromium.test.ts; `just requirements-update`.

## 2026-12-03

### Review comment threads are stored in the Markdown file (CR-543)

Reason: CR-543, issue #604: a review comment is now written into the Markdown file (a start marker, an end marker and a thread block, all hidden) instead of a `.comments.json` file next to it. Approved requirements changed, with the owner's agreement of 2026-12-03 recorded in the change specification: StRS-MDOKFSTUDIO-REVIEW-001 (threads of the document, and read-only threads of a comments file, are highlighted on their marked passage; a thread with missing, duplicated or misordered markers is orphaned with its reason), StRS-MDOKFSTUDIO-REVIEW-003 (a comment action is written into the open document as one undo step, no comments file is created, a thread of a comments file moves on its first action), StRS-MDOKFSTUDIO-REVIEW-012 (`preview.showComments` off turns review threads off entirely; the chips of ordinary comments are hidden as before) and StRS-MDOKFSTUDIO-REVIEW-015 (Thread inserts a thread in the `COMMENT` format; existing `<!-- THREAD` comments behave as before).

- Added: SwRS-MDOKFSTUDIO-REVIEW-225 (the format and its escaping), 226 (the placement of a new thread, the rendered page unchanged), 227 (anchored, or orphaned with one reason), 228 (an action edits the open document, one undo step, no file written), 229 (a thread of a comments file moves on its first reply or state change, a delete removes it from the file), 230 (the setting off refuses creation), all `proposed`.
- Changed: SwRS-MDOKFSTUDIO-REVIEW-001, -004, -012, -028, -038, -049, -054, -074, -094, -100, -107, -119, -133, -152, -186, -192 and -219; SwRS-MDOKFSTUDIO-PALETTE-114 (Thread in the new format); SwRS-MDOKFSTUDIO-TRUST-005 (comment messages edit the document; no write on save); StRS-MDOKFSTUDIO-REVIEW-008 (`proposed`: threads follow edits through their markers, the re-anchoring and the rename apply to comments file threads only).
- Changed: SwRS-MDOKFSTUDIO-REVIEW-119 no longer writes moved lines when the document is saved: a save never writes a comments file.
- Changed: SwRS-MDOKFSTUDIO-REVIEW-223 (`proposed`): its limit of 100 restyled elements counts the whole save the written comment causes (content patch, then threads) on a large document with edit mode off; known issues give the figures with edit mode on, where it does not hold, and say that a wide element the patch changed is measured again.
- Changed (review of the change): SwRS-MDOKFSTUDIO-REVIEW-049, -054 and -228 (a comment whose box was open while the document changed is refused unless the selected text is still at its place and renders nowhere else); SwRS-MDOKFSTUDIO-PALETTE-114 and REVIEW-226 (Thread opens the comment box where markers around the editor text would change the rendered page, and is not offered while a raw HTML block is open); SwRS-MDOKFSTUDIO-REVIEW-225 (sealing a drafted message keeps later messages and thread blocks apart); SwRS-MDOKFSTUDIO-BLOCK-266 (no Blank line block inside a thread block); SwRS-MDOKFSTUDIO-REVIEW-012 (threads of a text the page does not show yet are not posted).
- Changed (restyle cost): SwRS-MDOKFSTUDIO-LIFE-069 (a moved block gets every line attribute the host wrote or is rebuilt, and kept blocks are not taken out of the page); SwRS-MDOKFSTUDIO-LAYOUT-023 (Auto width keeps the verdict of a wide element while its content, its boxes and its surroundings are the same); SwRS-MDOKFSTUDIO-LAYOUT-007 and REVIEW-226 (the block after the hidden markers of a first thread keeps the 40 px gap, marked by the page).
- Verified: the tests named in each requirement; `just requirements-update` and `just requirements-lint`.

## 2026-12-02

### The package step refuses a VSIX that holds a secret (CR-539)

Reason: CR-539, Open VSX refused v1.14.0 because `out/bundle/excalidrawPreview.js` held the Firebase web configuration of excalidraw.com (a Google API key, rule `gcp-api-key`). The drawer is now built without it, and the package step scans the VSIX before anything is published. SwRS-MDOKFSTUDIO-TRUST-093 is `proposed`; no approved requirement is touched and no StRS changes (it derives from StRS-MDOKFSTUDIO-TRUST-014).

- Added: SwRS-MDOKFSTUDIO-TRUST-093 (S1 to S4): `scripts/package_secret_scan.py` scans every entry of the written VSIX, whatever the line length or extension and with no suppression marker, with the gitleaks v8.30.1 rules vendored unedited in `vendor/gitleaks/` (sha256 checked, `generic-api-key` skipped as Open VSX does) and the two token rules of `scripts/package-secret-rules.toml`; `npm run package` fails on a finding. `test/security/builtPackage.test.ts` scans the files the package ships in `just check`.
- Changed: SwRS-MDOKFSTUDIO-DIAG-131 scenario S3 (the drawer holds no web service configuration of excalidraw.com): `scripts/excalidraw-bundle.mjs` removes the property `VITE_APP_FIREBASE_CONFIG` of the engine's build environment object, which no code of the bundle reads, and fails the build when the property is not found once, or a key is left.
- Verified: `test/build/test_package_secret_scan.py` (the scanner on VSIX files written at run time), `test/build/bundleSplit.test.ts` and `test/security/builtPackage.test.ts` (the drawer holds neither the property nor a key; seen failing on `main`), `just requirements-update` and `just requirements-lint`.

### Dependency updates replace the eight Dependabot pull requests (CR-537)

Reason: CR-537, the updates of Dependabot pull requests #578 to #585 taken in one change. No approved requirement is touched and no StRS changes. Three texts only change a version number, and the one scenario added (SwRS-MDOKFSTUDIO-CODE-014 S7, a `proposed` SwRS) records a fix that the MyST 1.8 update brings.

- Changed: SwRS-MDOKFSTUDIO-CORE-070 scenario S3 (the reviewed `markdown-it-myst` version is now 1.1.0; `myst-parser` and `myst-to-html` move to 1.8.1, named in `scripts/myst-patches.mjs`, and the test of S3 edits the manifest of 1.1.0 into 1.1.1).
- Changed: SwRS-MDOKFSTUDIO-TRUST-075 scenario "Exact engine version" (`@plantuml/core` is now 1.2026.10).
- Changed: SwRS-MDOKFSTUDIO-DIAG-032 first known issue (the bundled engine is 1.2026.10) and the comment of its S8 test.
- Changed: `requirements/guidelines/project.guidelines.md` names `mermaid ^12.4.1`, and says GitHub draws a Mermaid fence with "its own Mermaid version (checked 2026-12-02: 12.3.0)": a GitHub preview of this branch, with a fence holding `info`, draws Mermaid 12.3.0, older than the site's 12.4.1, so the comparison with the site's version is dropped.
- Added: SwRS-MDOKFSTUDIO-CODE-014 scenario S7 (boundary): a caption given as an inline option, `{code-block caption="[A](a.md) **b**"}`, is shown once. On `main`'s packages (`myst-parser` 1.7.5, `markdown-it-myst` 1.0.19) the preview showed the link and the bold text of that caption twice, as the MyST parser read the option twice (mystmd #3117, #3118); with 1.8.1 and 1.1.0 it shows them once, as the `:caption:` line form always did. Test: `test/core/render/codeCaptionInlineOption.test.ts` (`@tests_req SwRS-MDOKFSTUDIO-CODE-014#S7`), seen failing with `main`'s packages and passing at this head. Line in `CHANGELOG.md`.
- Captured: `test/page/modules/plantuml-fixtures/syntax-error-pictures.json` captured again with `@plantuml/core` 1.2026.10, as the DIAG-032 known issue says (the 77 sources split in lines, passed to `renderToString` in the light and dark modes, in a real Chromium page; the same capture with 1.2026.9 gives the committed file byte for byte). Result: the capture changed only the entry that used `@startmath`, "a diagram kind the engine does not support, under !theme blueprint with a title" (light and dark): the engine now draws that kind as a plain picture of its text instead of the "Diagram not supported" banner. That entry, and the matching source of `test/page/plantumlErrorPicture.test.ts` (two sources), now use `@startflow`, a kind the engine still does not support, and the fixture was captured again with it; the other 76 entries are unchanged against `main`. No assertion intent changed: only the example kind did.

### The visual jobs run on a pull request only in their scope (CR-534)

Reason: CR-534, a pull request that changes no path the visual stage reads (docs, requirements, skills, CI files) ran the whole stage for nothing. SwRS-MDOKFSTUDIO-CORE-076 is `proposed`; no approved requirement is touched and no StRS changes.

- Changed: the new job `visual-scope` (`just ci-visual-scope`, `scripts/visual-scope.sh`, the list `scripts/visual-scope-paths.txt`) says `visual=true` or `visual=false`; `visual`, `visual-2` and `report` run only when it says `true` (a push to `main` and a dispatch always do), and `checks` accepts their skips only when the scope is `false` and nothing else was skipped (SwRS-MDOKFSTUDIO-CORE-076: S12, six rows added to the scenario, no new scenario ID).
- Verified: `test/build/test_visual_scope.py` (the script and the recipe on scratch repositories, the jobs, the step of `checks`) and `test/build/visualScope.test.ts` (the list covers what the builds import); `just requirements-update` and `just requirements-lint`.

### `just check` runs its steps at the same time (CR-534)

Reason: CR-534, `just check` ran its fifteen steps one after another; the steps that do not read each other's output now run at the same time, so the local check is quick and a failure names its step. SwRS-MDOKFSTUDIO-CORE-099 is `proposed`; no approved requirement is touched and no StRS changes (it derives from StRS-MDOKFSTUDIO-CORE-007, whose `derived_by` and links list it).

- Added: SwRS-MDOKFSTUDIO-CORE-099 (S1 to S6): the runner `scripts/run-steps.sh` starts each step of `just check` when its prerequisites passed, writes one log per step under `out/reports/check/`, prints one line per finished step, the whole log of a failed step, a summary and the total time, marks the steps that need a failed step `not run`, and stops the process tree of each running step on INT or TERM. `format` runs alone first; `unit`, `contracts` and `security` start after `compile`; `release-tests` runs pytest with `-n auto` (pytest-xdist, in the `docs` group) and refuses with a message when pytest-xdist is missing.
- Verified: `test/build/test_check_runner.py` (runner on stub steps, interrupt, the two recipes); `just requirements-update` and `just requirements-lint`.

### draw.io diagrams drawn natively in the preview, on the common diagram renderer (CR-535)

Reason: CR-535, issue 557, a second diagram kind on the registry of CR-527: draw.io. The drawer is the vendored draw.io viewer, shipped unedited with its stencils and loaded only on a page that holds a draw.io figure. All new requirements are `proposed`; no approved requirement changes.

- Added: StRS-MDOKFSTUDIO-DIAG-018 (a writer reads a draw.io diagram in the page).
- Added: SwRS-MDOKFSTUDIO-DIAG-138 (the fence and the body directive), DIAG-139 (the engine draws with its bundled shapes and stencils, no request, no violation, nothing of the file run; the vendored files are checked and shipped unedited), DIAG-140 (the theme by `adaptiveColors`, the redraw, the transparent picture), DIAG-141 (the pages of a file and `:page:`), DIAG-142 (a broken source or an unavailable engine shows its reason and source).
- Changed: SwRS-MDOKFSTUDIO-DIAG-128 (a draw.io drawing is exported as its picture, S1), DIAG-129 (the draw.io script follows its figure, S1), DIAG-134 (the draw.io forms and the `.drawio.svg`, `.drawio.png` and `.dio` rows, S1 and S2), DIAG-135 (the `:page:` option and its rows, S1 and S2), DIAG-136 (the texts with the draw.io label), DIAG-137 (the click, verification notes).
- Clarified: SwRS-MDOKFSTUDIO-DIAG-135 S2 (an option of a kind with no list of values, written with no value, warns and is ignored; the parser reads a bare option as `true`, so `:page: true` is the same case).
- Decision: the page colour a diagram saves is not drawn (the picture is transparent); stated as a limit in `docs/user/drawio.md` and in SwRS-MDOKFSTUDIO-DIAG-140 S3.
- Verification: the draw.io scenarios run in headless Chromium under the page's own policy with the built drawer; each is named in the verification notes of its requirement.

### One model for Mermaid, PlantUML and Vega (CR-528)

Reason: CR-528, Mermaid, PlantUML and the two chart kinds use the common diagram renderer of CR-527: the directive that names a file, the image link, the shared options and one error layout. No approved requirement changes (StRS-MDOKFSTUDIO-DIAG-001 and DIAG-006 are untouched).

- Added: SwRS-MDOKFSTUDIO-DIAG-143 (a fence, a directive with a body or a block outside the document tree share one figure markup; the `{mermaid}` directive is the extension's).
- Added scenarios: SwRS-MDOKFSTUDIO-DIAG-121 S5 (a chart directive with a body), DIAG-122 S4 (a chart file reads its data next to the file), DIAG-135 S4 (the alternative and the width reach the drawn picture of each kind), DIAG-136 S3 (a Mermaid text over its 50,000 characters, from a file or a fence, reaches the page whole and Mermaid draws its own limit picture; the two tests that prove it, `diagramFileLimits.test.ts` and `mermaidTextLimit.test.ts`, point their `@tests_req` at it instead of at DIAG-009).
- Changed: SwRS-MDOKFSTUDIO-DIAG-134, DIAG-135, DIAG-136 and DIAG-137 gain the rows of Mermaid, PlantUML, Vega-Lite and Vega (forms, shared options, labels "Mermaid", "PlantUML" and "Chart", the click).
- Changed: SwRS-MDOKFSTUDIO-DIAG-068 (S2 now shows the caption under the figure, as every kind; the Known issue is removed; S8 adds the image link's base), DIAG-105 (the injected image takes the diagram's alt and width; the message also has the class `myst-diagram-error`), DIAG-023 and DIAG-032 (the shared error class, the source panel of a diagram read from a file), DIAG-015 and DIAG-123 (the shared error layout; the chart reason starts closed), DIAG-121 (S1 names the common classes; the Known issue about a missing chart directive is removed), DIAG-129 (the registry's `data-diagram-kind` marker; one script for both chart kinds).
- Changed: StRS-MDOKFSTUDIO-DIAG-009 (the image link and the shown options for PUML files), DIAG-015 (the chart directives and image links), DIAG-017 (the kinds that have rows). All three are `proposed`.
- Decision: the caption of a PUML file directive was ignored and is now shown (the owner's choice diagrams-native-Q6); the chart reason `details` starts closed (diagram-align-Q2 A).
- Markers: `@implements_req` moved with the code to `diagramKindSteps.ts`, `diagramKinds.ts`, `figureSizes.ts`, the page modules and `webviewScripts.ts` (the DIAG-129 marker left `webview.ts` with the script injection); the tests carry `@tests_req` in `diagramKindsShipped.test.ts`, `diagramKindsNested.test.ts`, `diagramFileLimits.test.ts`, `diagramFileJar.test.ts`, `diagramFileClick.test.ts`, `diagramFileErrors.test.ts`, `diagramFileExport.test.ts`, `diagramSourcePanelStyles.test.ts`, `chartCsp.test.ts` and `test/visual/diagramFileScenarios.ts`.
- Verification: `just requirements-update` leaves no diff, `just check` and `just preflight` (static stage) pass.

### The heavy CI runs integration and stress in two parts (CR-530)

Reason: CR-530, the heavy run takes about 20 minutes because `integration` and `stress` run their real VS Code windows one after the other. Each becomes two legs that run side by side; the tests, repetitions and gates do not change. SwRS-MDOKFSTUDIO-CORE-076 is `proposed`; no approved requirement is touched and no StRS changes.

- Changed: the job `integration` is the legs `integration (1)` and `integration (2)` (`just ci-integration [PART]`, launcher argument `--part`), each uploading `e2e-integration-<part>-attempt-<n>`; `report` merges the newest attempt of each part with `scripts/merge-integration-parts.mjs`, and "Re-run failed jobs" re-runs the failed part only (SwRS-MDOKFSTUDIO-CORE-076: S2, S3, S12).
- Changed: the job `stress` is the legs `stress (1)` and `stress (2)` (`just ci-stress [REPEAT] [SHARD]`, `STUDIO_STRESS_SHARD`) that share the scenarios, never their rounds (S12).
- Changed: a later Pages deploy selects a heavy run whose four legs succeeded, or a run made before the parts with its bare `integration` and `stress` jobs (S6).
- Verified: `just requirements-update` and `just requirements-lint`; the new tests are named in the verification notes.

## 2026-12-01

### Charts and diagrams take the theme's colours (CR-536)

Reason: CR-536, the Vega and Mermaid charts and diagrams that kept fixed colours now follow the editor theme. Four proposed SwRS change; no approved requirement (StRS DIAG-001 and DIAG-006) changes.

- SwRS-MDOKFSTUDIO-DIAG-005: S4 gains the chart fallback colours (accent, background and foreground, light and dark); new S6 (the treemap, mindmap, timeline, kanban and radar take the chart palette, each label at 4.5:1 or more, treemap labels in the foreground, the author's fill, opacity and label colour win) and new S7 (a Sankey is repainted with the palette, its links are no longer multiplied, an author's `nodeColors` are kept), both declared in the frontmatter `scenarios:` and the body. Known issues added: the ramp fallback constants apply only to an unreadable or fully transparent background or accent (a white page gives #eaf0f8), a Sankey colour equal to a default one is repainted, a Sankey of more than eight nodes repeats colours unevenly, the multiply rule stays in the diagram style sheet, and under the page policy the leaf labels of a treemap lose their inline style.
- SwRS-MDOKFSTUDIO-DIAG-123 S1: a heatmap or ramp goes from the background mixed with 10 % of the accent to the accent, and the Vega path, shape and rule marks use the muted colour.
- SwRS-MDOKFSTUDIO-DIAG-009 S2: the key holds the chart palette and the diagram style sheet.
- SwRS-MDOKFSTUDIO-DIAG-128 S1: the exported heatmap keeps its legend gradient, the exported Sankey its repaint.
- Markers: the `@tests_req` stand-ins of `chartTheme.test.ts` and `mermaidTheme.test.ts` now name DIAG-005 S4, S6 and S7; `chartCsp.test.ts` carries DIAG-123 S1, DIAG-128 S1, DIAG-005 S6 and S7 on the new Chromium cases.
- Verification: the three new Chromium cases (heatmap legend gradient after the export snapshot, Sankey palette, treemap labels) fail on the parent of the round 1 commit and pass on this branch; see the round notes of CR-536.

### okf-schema 0.19.0 for the requirement checks (CR-533)

Reason: CR-533, the owner asked for the latest okf-schema release at the start of batch-11. No requirement changes.

- Bumped okf-schema to 0.19.0 (`pyproject.toml` `>=0.19.0`, `uv.lock` 0.19.0). No requirement, schema or `config.yml` change; the packaged okfreq skills and `okfreq init` output are unchanged, so `.agents/skills/okfreq*` and `requirements/guidelines/requirements.guidelines.md` are not refreshed.
- 0.19.0 also checks the links of `index.md` and `log.md` (W2): 9 new warnings, all link examples in inline code (`log.md`; the `palette-slash/index.md` summaries of PALETTE-004, -092, -203, -264), like the existing W2 on SwRS bodies. No target runs `--strict`; nothing fails.

### Site tables, release steps, the simulated VS Code host and where each marker sits (CR-531)

Reason: CR-531 "site", the six site retouches: tables span their column with left headers, How we ship shows the steps of a release, How we test calls its simulated level the simulated VS Code host, and the Requirements home shows where `@tests_req` and `@accepts_req` sit. All three requirements are `proposed`; no approved requirement is touched and no StRS changes.

- Changed: the Requirements home draws where each marker sits (`@implements_req` in the code, `@tests_req` with a SwRS scenario in a test of any level, `@tests_req` with a StRS path on the simulated VS Code host, `@accepts_req` with a StRS path in real VS Code), with a new scenario S7, and its figures hold ten cards, none counting the known issues (SwRS-MDOKFSTUDIO-CORE-069: statement, S5, new S7).
- Changed: the Tested by list of a scenario card keeps the side margin of the GIVEN, WHEN and THEN columns (SwRS-MDOKFSTUDIO-CORE-082: S5).
- Changed: every table of the site spans the width of its column with its headers aligned left and scrolls in its own box when it is wider (SwRS-MDOKFSTUDIO-CORE-086: statement, new S5).
- Changed (wording only): the level "simulated bench" is renamed "simulated VS Code host" in `requirements/guidelines/project.guidelines.md`, with no change of rule.
- Verification: the new tests named in the verification notes of the three requirements fail on the sources before the change and pass after it.

### A common diagram renderer and Excalidraw drawn natively (CR-527)

Reason: CR-527, the diagram kinds that are drawn in the page share one registry, one figure pass and one runtime, and Excalidraw is the first kind to use them. No approved requirement changes (StRS-MDOKFSTUDIO-DIAG-001 and DIAG-006 are untouched).

- Added: StRS-MDOKFSTUDIO-DIAG-016 (a drawing made in Excalidraw shows in the preview) and DIAG-017 (a diagram kind is written, optioned and read from a file the same way).
- Added: SwRS-MDOKFSTUDIO-DIAG-130 (the fence and the directive), DIAG-131 (fonts, nothing leaves the page, the classic bundle and its licences), DIAG-132 (theme, redraw and cache), DIAG-133 (a broken scene, an unavailable engine), DIAG-134 (the forms that name a file and the image link), DIAG-135 (the shared options), DIAG-136 (a file read under the include rules, a changed file redraws), DIAG-137 (the click on a drawing).
- Changed: SwRS-MDOKFSTUDIO-DIAG-068 (the refusal texts come from one shared module; the texts are unchanged), DIAG-128 (the registry and the common figure pass), DIAG-129 (the script follows the figure, whichever way the drawing is written).
- Verification: the Excalidraw scenarios run in headless Chromium under the page's own policy with the built drawer; each is named in the verification notes of its requirement.

### A reader's scroll just after a height change is kept and reported (CR-532)

Reason: CR-532, a bug: in the frame between a height change and the page's pass that settles it, a scroll the reader made (a key, a wheel) was counted as caused by the layout, taken back to the stored anchor and not reported. Both requirements are `proposed`; no approved requirement changes.

- Changed: a pending scroll while blocks move, with an input of the reader within the last 400 ms (wheel, touch, press on the scroll bar, middle button, a scrolling key outside a text field, a select, a button or a summary), stays where the browser put it, becomes the anchor and is reported with the line read on the new layout; the content under the reader moves once by the height that changed above it. A pending scroll with no such input (a clamp) still re-applies the stored anchor and is not reported (SwRS-MDOKFSTUDIO-LIFE-119 S4: the row on the pending scroll is split in two; SwRS-MDOKFSTUDIO-LIFE-108 S1: a new case).
- Added: four Known issues on LIFE-119: the move of the content by the changed height, the scroll-bar press seen only where the scroll bar shows, what the Chromium test does and does not prove (a key, not a wheel), and the scrolls the page makes itself in that frame, which are still taken back.
- Verification: the unit tests of `test/page/runtimeScroll.test.ts` that assert a kept scroll (3 of the 7 run) and the Chromium reader case of `test/page/readerScrollInChromium.test.ts` (10 of 10) fail on the sources before the change and pass after it; the tests that assert the anchor is re-applied pass before and after.
- Changed after the first CI run (2026-12-02): the Chromium test starts the browser with `--disable-smooth-scrolling`; on the Linux runner a key scroll is animated and its first scroll event comes after the pass, so the one-frame window was missed (SwRS-MDOKFSTUDIO-LIFE-119: the verification Method and the Known issue on the Chromium test; SwRS-MDOKFSTUDIO-LIFE-108: the verification Method). No approved requirement changes.

### The writing skill has a Codex plugin manifest (CR-529)

Reason: CR-529, issue 556: the findings of a security scan ask for a Codex plugin manifest. Both requirements below are `proposed`; no approved requirement is touched.

- Added: the packaging also provides `.codex-plugin/plugin.json`, which names the plugin, redirects no skill and carries a complete `interface` object whose assets are tracked files of the repository; its refusals are a missing interface field, a capability outside `Interactive`, `Read` and `Write`, an asset or screenshot path that is absolute, outside the repository, without `./` or naming no file, and a `.vscodeignore` that would ship it (SwRS-MDOKFSTUDIO-CORE-074: description, normative behaviour, S1, S2 and verification notes).
- Changed: the version script writes that manifest too, and the version commit holds six files instead of five (SwRS-MDOKFSTUDIO-CORE-075 S1 and verification criteria).
- Verified: `just requirements-update`, `okfreq validate --check-links --project-root .` and `test/build/test_plugin_manifests.py` with `test/build/test_release.py`.

### The host serves the includes of a diagram from the base its render wrote (CR-526)

Reason: CR-526, issue 557, a bug: the gate of an include request refused the include bases SwRS-MDOKFSTUDIO-DIAG-068 S8 writes, so a `!include` of a `{uml}` file diagram or of a diagram in an included document showed `could not be read`. Both requirements are `proposed`; no approved requirement changes.

- Changed: a `from` is served when it is an id the host gave in an answer of this document or an include base written by a render of this document that the preview applied, since the preview last followed another document; both share the 1024 remembered ids and are cleared together (SwRS-MDOKFSTUDIO-DIAG-053 S3, S8; SwRS-MDOKFSTUDIO-DIAG-068 S8).
- Added: the Known issue on a render that writes more than 1024 distinct include bases (SwRS-MDOKFSTUDIO-DIAG-053).
- Verification: the new tests named in the two requirements' verification notes fail on the sources before the fix and pass after it.

### Two statements on a failed PlantUML figure follow the page (CR-521)

Reason: CR-521, a further verification found two statements of the proposed SwRS-MDOKFSTUDIO-DIAG-032 that the page does not bear out. No behaviour and no approved requirement changes.

- Corrected: U+2003, U+3000, U+FEFF or U+202F before `@start` at the very start of a PlantUML block, with at most other white space before it, is trimmed off by the page before the engine and the error-picture check read the source, so a valid diagram is drawn with its source hidden, and a JSON, YAML or EBNF diagram that does not parse ends in the state `error` with its source shown, under its own message; under a comment the engine draws the banner for them. U+200B and U+0085 give the banner in both places, and so does a U+0000 typed in a fenced block, which Markdown turns into U+FFFD. The page does not hold a U+0000 before `@start` in a `.puml` file, at the start of the file or under a comment, and there a JSON diagram that does not parse ends in the state `error` with its source shown, under its own message. The start line is read after U+0001 to U+0020 and no-break spaces, not after every control character as the entry of the fourth verification says (SwRS-MDOKFSTUDIO-DIAG-032 S8: the row on the start line, a new row on the trimmed characters and a new row on a U+0000 in a `.puml` file).
- Removed: from the Known issue on the kind, the statement that a JSON, YAML or EBNF diagram reached only through an include counts as drawn when it fails; of the 27 include forms run, each one the engine answered with an error picture ended in the state `error` (SwRS-MDOKFSTUDIO-DIAG-032, Known issues).
- Changed (wording only): the same Known issue speaks of the start-line forms the S8 row on the start line names, where it spoke of those the verification lists (SwRS-MDOKFSTUDIO-DIAG-032, Known issues).

## 2026-11-27

### Source panels show only under a figure that failed (CR-521)

Reason: CR-521, the owner's decision that a drawn diagram or chart shows no source panel. Two approved requirements change, StRS-MDOKFSTUDIO-DIAG-001 and StRS-MDOKFSTUDIO-DIAG-006, with a new `approved_at`; every other requirement below is `proposed`.

- Changed (approved): a Mermaid or PlantUML figure keeps its source available when the diagram fails to render, where it was shown under every figure (StRS-MDOKFSTUDIO-DIAG-001: description, user need, Reading, use case diagram, scenario path and normative text; StRS-MDOKFSTUDIO-DIAG-006: Reading).
- Changed: the "Diagram source" disclosure of a Mermaid or PlantUML figure is shown, in the preview and the HTML export, only when the render state is `error` or `unavailable` (SwRS-MDOKFSTUDIO-DIAG-001 S1; SwRS-MDOKFSTUDIO-DIAG-023 S1, S4 and S7; SwRS-MDOKFSTUDIO-DIAG-068 and DIAG-105 S3, wording).
- Changed: the Chart source section follows the same rule, and the HTML export no longer shows it under a drawn chart (SwRS-MDOKFSTUDIO-DIAG-121, S4 retitled; SwRS-MDOKFSTUDIO-DIAG-123 S3).
- Changed (wording only): SwRS-MDOKFSTUDIO-BLOCK-014 S3 and S7 name the source disclosure of a failed figure; StRS-MDOKFSTUDIO-DIAG-009 and DIAG-015 say when the source shows.
- Changed after verification: the built-in PlantUML engine answers a source it cannot draw with a picture of its own error, and such a figure now ends in the state `error`, with the picture kept and its source shown; a diagram that writes the same words is drawn (SwRS-MDOKFSTUDIO-DIAG-032: statement, S5 first row, new scenario S8, Known issues and verification notes). The verification criteria of SwRS-MDOKFSTUDIO-DIAG-001 name when the "Diagram source" disclosure shows.
- Changed after a second verification: an EBNF grammar (its first `@start` line is `@startebnf`, whatever comes before it) whose picture from the built-in engine writes "Syntax error!" more often than its source does outside its PlantUML comments is also a failed render, in the light and dark modes, under any style or bundled theme; a drawn grammar that writes those words in a mainframe, title, header, footer, legend, caption, comment, terminal or special sequence, a creole text or a mind map stays drawn; the "[From ... (line N) ]" banner drawn by hand counts too. No approved requirement changes (SwRS-MDOKFSTUDIO-DIAG-032: S8 rows, Known issues on the engine release and its fixture, includes, words the picture does not show or shows more often than the source, and sources drawn without an error, verification notes and criteria).
- Changed after a third verification: every error picture of the built-in engine (the banner, the unsupported kind, and the JSON, YAML and EBNF messages, each of these three only for its own `@start` kind) is a failed render when its picture writes the message more often than its source does outside its comments, whatever the picture draws around the message (a title, a background, a theme); JSON or YAML that does not parse under a title, `!theme blueprint` or a `<style>` document background now ends in the state `error`, and a drawn JSON value, salt text, mind map or WBS root that writes a message stays drawn. No approved requirement changes (SwRS-MDOKFSTUDIO-DIAG-032: S8 rows, Known issues on the empty diagram, the kind read from the source, the messages written where the error picture does not draw them and the texts the engine draws twice, verification notes and criteria).
- Changed after a fourth verification (2026-12-01): the kind of a PlantUML diagram is read from its start line as the built-in engine reads it: the first line that begins with `@start` in lower case after any control characters, spaces and no-break spaces, inside a `/' '/` comment of several lines too, and whose word begins with `json`, `yaml` or `ebnf` in any case, whatever is glued after it; unparsable data after `@startjson5`, `@startjsonc`, `@startyaml_x` or a tab, and a bad rule after `@startebnf2` or `@startEBNF123`, now end in the state `error` with their source shown, and a drawn diagram after such a start word stays drawn. No approved requirement changes (SwRS-MDOKFSTUDIO-DIAG-032: S8 rows and a new row on the start line, the Known issue on the kind, verification notes and criteria).

### The published site has a video gallery

Reason: CR-522. All requirements below are `proposed`; no approved requirement is touched.

- Added: the Pages site writes `videos.html` with the presentation video first, then one card per clip folder that holds its WebM; each card is a video, with its poster when the folder holds one, that loads no video file before a click. A script of the page starts a video on a click on its picture while it is neither loaded nor started, and leaves every other click to the browser's own controls (SwRS-MDOKFSTUDIO-CORE-098, from StRS-MDOKFSTUDIO-CORE-008).
- Changed (text): SwRS-MDOKFSTUDIO-CORE-086 names seven links in the site header, Videos between Gallery and Requirements: description, normative text and the text of scenarios S1 and S2. The scenario titles do not change.
- Clarified: scenario S1 of SwRS-MDOKFSTUDIO-CORE-095 covers a page written from Markdown, a docs page or the README; no behaviour changes.
- Changed (text): StRS-MDOKFSTUDIO-CORE-008 adds the videos to what a reviewer browses on the published site: description, user need, normative behaviour and stakeholder intent.

### A new comment updates only its highlights

Reason: CR-517, issue 547. The requirements below are `proposed`; no StRS changes.

- Added: when the page receives the comment threads again, it changes only the highlights, badges and orphan entries whose thread has another place or shown state than before, and measures its source positions again only when a block of the content can have moved, with the same result as placing every thread from nothing (SwRS-MDOKFSTUDIO-REVIEW-224, from StRS-MDOKFSTUDIO-REVIEW-001 and StRS-MDOKFSTUDIO-REVIEW-003).
- Clarified: the verification note of SwRS-MDOKFSTUDIO-REVIEW-028 names the function that now writes an orphan entry; no behaviour changes.
- Changed after review: a highlight can move a block (its line wraps anew, and it counts for `:last-child` rules), and so can a badge inside a block that holds another element, also while comments are hidden and also where the size of the content does not change. The page measures its source positions again for each of these changes and for a badge below a block, comments shown or hidden (SwRS-MDOKFSTUDIO-REVIEW-224, S4 rewritten, new scenario S5 for the changes that do not measure).
- Changed after a second review: the result is that of placing every thread from nothing unless an earlier highlight started or ended where two text nodes of the content touch, as the first line above did not say. Such a highlight joins the two, and a new Known issue says what a later list then shows. The page code before this change, which removed and placed every thread for each list, gives the same pictures; no rendered page that was checked holds such nodes (SwRS-MDOKFSTUDIO-REVIEW-224: statement, S1, S2, S5, Known issues and verification criteria).

## 2026-11-26

### Comment creation no longer restyles the whole document

Reason: CR-516, issue 547. All requirements below are `proposed`; no StRS changes.

- Added: saving one comment on the generated large review document restyles at most 100 elements (SwRS-MDOKFSTUDIO-REVIEW-223, from StRS-MDOKFSTUDIO-REVIEW-003).
- Changed: the content root says with `data-okf-aligned-float` whether it holds an aligned image, figure or table, and no style rule tests it with `:has()`; the layout is unchanged (SwRS-MDOKFSTUDIO-LAYOUT-043, new scenarios S7 and S8).
- Changed: the Comment button follows the selection at most once per animation frame, and a scroll moves it without reading the selection; after a change of the page under the selection, the selection is read again once at the next frame, and the next scroll keeps or removes the button as the selection then is; the comment shortcut pressed before that frame answers the selection as it is then (SwRS-MDOKFSTUDIO-REVIEW-038, new scenarios S7, S8, S9 and S10).
- Changed: the copy button and the edit mode outline answer the pointer at most once per animation frame (SwRS-MDOKFSTUDIO-CODE-017, new scenario S10; SwRS-MDOKFSTUDIO-BLOCK-017, new scenario S8).
- Added: the scroll report turns an unchanged selection into text once, and again after anything that can change that text (SwRS-MDOKFSTUDIO-LIFE-108, new scenario S11).
- Clarified: a selection ending at offset 0 of a block is covered with nested blocks (SwRS-MDOKFSTUDIO-REVIEW-049, verification note); the page tests that need Chromium run in the visual stage (SwRS-MDOKFSTUDIO-CORE-076 S12).

### How we test page

- Changed (`proposed`, text): SwRS-MDOKFSTUDIO-CORE-086 names six links in the site header, How we test between How we ship and Gallery: description, normative text and the text of scenarios S1 and S2. The scenario titles do not change, and no approved requirement is touched.

### Enter and click in an admonition open the selected element

Reason: CR-514, the owner's answers of 2026-11-26. All requirements below are `proposed`; StRS-MDOKFSTUDIO-BLOCK-003 is unchanged.

- Reversed: the 2026-10-29 entry "A click in the body of a GitHub alert opens the whole alert". A click on a paragraph or a list item in the body of a MyST admonition or a GitHub alert opens that paragraph or item on its own lines; only the title or the frame opens the whole admonition or alert (SwRS-MDOKFSTUDIO-BLOCK-014 S1 and S3, BLOCK-017 S2, BLOCK-262 S5). SwRS-MDOKFSTUDIO-GFM-009 has no normative change.
- Changed: Enter opens the editor of the selected element only, also inside an admonition or an alert (SwRS-MDOKFSTUDIO-BLOCK-254, new scenario S5; in a tab set the first inner block is the tab panel and Enter opens the tab item).
- Changed (block editor in an admonition or an alert): the move chord moves the edited direct block among the admonition's blocks and a refusal shows next to the admonition's insert point (SwRS-MDOKFSTUDIO-BLOCK-130 new scenario S8, BLOCK-109 S8, BLOCK-262 S2); the host swaps two blocks of one quote prefix (BLOCK-117 new scenario S7; blocks under different prefixes are refused with the reason it already gives for ranges that do not match the document); the arrows at the edges of a list inside an admonition keep the editor (BLOCK-079 S6).
- Changed (emptied block of an alert body): the placeholder line an erased block leaves is the alert's prefix alone, so the alert stays whole (SwRS-MDOKFSTUDIO-BLOCK-264 S4, new scenario S5).
- Fixed (found while capturing the new visual scenarios): an admonition of a directive scrolls its own overflow, so the sticky palette of an editor opened inside it covered the text box; it lets its overflow show while it holds the editor (SwRS-MDOKFSTUDIO-PALETTE-021, new scenario S9).
- Fixed (second review round): inside an admonition, an alert, a callout or a dropdown no block maps a fence line of a directive around it, and what a directive builds without a position maps that directive's lines, so a click, Enter, an erased editor or the move chord acts on a whole directive and never cuts a fence (SwRS-MDOKFSTUDIO-BLOCK-014 S3, BLOCK-130 S8). Text written on a directive's opening line (a one-line body, a card title, a table caption) is no block of its own there (BLOCK-260, new scenario S7); the body of a version admonition maps the lines it is written on (SwRS-MDOKFSTUDIO-MYST-001 S4). Outside a box nothing changes.
- Clarified: a block of an alert body with a lazy continuation line writes an empty placeholder line (SwRS-MDOKFSTUDIO-BLOCK-264 S4).
- Clarified (third review round): the table of a `{table}` directive of a box, with or without a caption, is no direct block, so neither it nor its neighbour moves past it (SwRS-MDOKFSTUDIO-BLOCK-130 S8). The header and footer of a card inside a box are now tested (BLOCK-260 S7).
- Fixed (third review round): an admonition left open at the end of the file no longer takes the closing fence of a block inside it for its own, so that block stays a block of its own, whole (SwRS-MDOKFSTUDIO-BLOCK-014 S3, BLOCK-130 S8; no normative change).
- Fixed (fourth review round): inside an admonition or an alert, Enter on a block held directly by a list item no longer takes the opening or closing line of a directive around it: the renderer gives that block its lines, to the line before the next block of the item or the end of the item and never across a fence, and a later paragraph of an item whose first line is not known is no block of its own (SwRS-MDOKFSTUDIO-BLOCK-014 S3, new table row; BLOCK-254 S3).
- Changed (fourth review round): the host refuses a move that would give the first place of an admonition or alert body to a `---` line, or the first place of an admonition without a title, or of a callout, to a heading (SwRS-MDOKFSTUDIO-BLOCK-124 statement and new scenario S7, with two known issues; BLOCK-130 related requirements).
- Fixed (fifth review round): inside an admonition or an alert, a dollar formula or a LaTeX environment held by a list, a quote or a definition that the renderer cannot place on its own lines, inline HTML wrapped in a definition of several lines, and a `<details>` whose closing tag has more HTML right under it, no longer open other lines or part of themselves: they are no block of their own and the block around them, which holds all their lines, opens (SwRS-MDOKFSTUDIO-BLOCK-014 S3, new table row; BLOCK-254 S3).
- Fixed (fifth review round): the two first-place refusals of the move chord also cover a `{div}` that a `:class:` option, a block of options or a `class=` attribute makes a callout, and admonition names written with spaces, classes or capitals (SwRS-MDOKFSTUDIO-BLOCK-124 S7).
- Fixed (sixth review round): inside an admonition or an alert, a block no longer opens one of the two tag lines of an HTML element without the other (a heading, a rule, a quote or a formula of a list item above a closing tag; a tag written above a table; elements the preview pairs otherwise than the source): a block of a list item with a known first line of its own takes only the blank lines under it, and a block that would still hold one tag line is no block of its own, with everything under such a list or list item. A formula directly in the body that cannot be placed on its own lines (also one with text after it at the start of a paragraph of several lines), and a formula of a table row, also open the block around them (SwRS-MDOKFSTUDIO-BLOCK-014 S3 rows and criteria; BLOCK-254 S3).
- Fixed (sixth review round): a click on the frame of a `{div}` callout opens it from its opening fence to its closing fence (SwRS-MDOKFSTUDIO-BLOCK-014 S3, the admonition row now names callouts).
- Changed (sixth review round): the two first-place refusals of the move chord cover any `{div}` whose options name `callout-` anywhere, so that no YAML spelling of the class escapes, also when it gets no callout class (SwRS-MDOKFSTUDIO-BLOCK-124 S7).
- Fixed (sixth review round): in the body of a directive of a box, the box's own included, that starts with a `---` block of options and holds a later line reading `---`, the renderer maps every block one line down, so none of them is a block of its own and the box opens instead of other or blank lines (SwRS-MDOKFSTUDIO-BLOCK-014 S3 row and criteria; BLOCK-254 S3).

### Frontmatter: rows with an error or a warning are coloured (CR-513)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-FMSCHEMA-084 (an error or warning field row shows its name in the severity colour on a tinted background of that colour and a wavy underline in that colour under its value; info field rows keep the plain look; new scenario S8, a value cell being edited has no underline; new scenario S9, in edit mode a marked name cell highlights under the pointer like the other editable cells and keeps its severity colour; new scenario S10, in the Dark, White and Cream modes the marked rows take their colours from the palette of the mode, whatever the VS Code theme; new known issue, the whole-document error row still takes the VS Code theme's background in those modes), SwRS-MDOKFSTUDIO-FMSCHEMA-023 (the "Schema could not be parsed" warning row is shown in the warning colour on a tinted background, across the table, with its text wrapped; new scenario S10, its colours in the Dark, White and Cream modes come from the palette of the mode)
- Reason: a field with a validation error was only signalled by the badge of the table title: no rule styled the field rows or the whole-document warning row
- Tests: test/core/preview/fieldIssueStyles.test.ts, test/visual/scenarioDefinitions2.ts (v32 to v35)

### Auto width: only top-level blocks widen (CR-511)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-LAYOUT-023: the normative text states that only a top-level block, or an image alone in a top-level paragraph, widens in Auto, and a nested block keeps its Margin layout (new scenario S9; the list-item row moves from S8 to S9; the Known issue on nested blocks is removed). A Known issue is added on the image alone in a top-level paragraph: a linked one is not widened, and a paragraph holding no text and several images, at least one of them not wrapped in a link or another element, is measured and marked as a whole, once, from its first image's sizes.
- Reason: the owner decided nested blocks stay in their container; widening them would be a new specification. The added Known issue records what the code does today. No behaviour change.

### Grid paste from a header cell: the missed editor reopen did not reproduce (CR-512)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-TABLE-120, verification notes only (the behaviour and its scenarios are unchanged; the real-window method names `scenarioTableGridPasteFromHeader`, scenario S3)
- Outcome: cannot reproduce. The first takes of the clip paste-spreadsheet-cells found the cell editor closed after the paste; the real-window runs and the clip takes, made on a branch whose product code (`src/`, `sphinx/`) is identical to that of commit `3478f09`, all found it reopened in the header cell
- Tests: test/integration/realInput/tableGridPaste.ts

### The CI visual stage in two parts (CR-515)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-CORE-076: the visual campaign runs in two parts, in the jobs `visual` and `visual-2`, and `report` merges their manifests; S2, S3 and S4 name `visual-2`, S6 requires a live artifact of both parts, and the new scenario S12 (parts of the visual stage) holds the split, the refusals of the parts and the merge. The normative statement is unchanged. Reason: CR-515, the single `visual` job ran out of its 15-minute limit. No approved requirement is touched and no StRS changes.
- Code: test/visual/capture.py (`--part`), test/visual/merge_parts.py. `requirements/config.yml` adds `test/visual` to the source directories of rendering-core, beside `test/site`, so that these two markers count.
- Tests: test/build/test_visual_parts.py (new), test/build/test_workflows.py, test/build/test_select_e2e_run.py

### Scenario coverage of the trust and security behaviours (CR-505, round 3)

- Changed (`proposed`, markers and tests): every scenario of the live, non-exempt SwRS of trust-security has at least one `@tests_req ...#S<n>` marker; the 18 scenarios that had none are covered by new unit tests or by existing tests that walk them. No scenario is pruned, no scenario text or normative text changes, no approved requirement is touched, and no file under `src/` changes.
- Changed (markers, no requirement text): each `#S<n>` marker of these SwRS was read again against its test. A marker stays where the test sets up the scenario, or a row of its table, and observes the outcome; the others are moved to the scenario the test walks or removed.
- Changed (verification notes): SwRS-MDOKFSTUDIO-TRUST-001, 005, 007, 012, 022, 025, 036, 042, 052, 059, 065, 074, 090 and 092 name the tests as marked now. `requirements/guidelines/project.guidelines.md` ("Benches") says where the acceptance walks sit and that the StRS coverage mode is not switched.

### StRS acceptance tests of trust and security, and the acceptance job (CR-505, first round)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-CORE-076 covers the new CI job `acceptance` (one shard per e2e group with a file under `test/integration/acceptance/`): normative text and S1 to S6 name it beside `integration` and `stress` (S6: a dispatch run now needs `stress` too, as a push run does), and the new scenarios S7 (the shards and the refusals of the launcher and of the VSIX unpacking), S8 (their artifacts), S9 (the newest attempt and the acceptance stage of the report), S10 (tagging needs the job) and S11 (a later Pages deploy needs every shard). Reason: CR-505. No approved requirement is touched; StRS-MDOKFSTUDIO-CORE-007 names no job and does not change.
- Changed (markers, no requirement text): five trust and security paths (StRS-MDOKFSTUDIO-TRUST-001 S1, TRUST-004 S1, TRUST-006 S1, TRUST-009 S1 and S2) are walked in a real VS Code window under `test/integration/acceptance/` (`@accepts_req StRS-MDOKFSTUDIO-TRUST-...#S<n>`). The checks of the installed package (the visible texts and the icon of StRS-MDOKFSTUDIO-TRUST-012) and of the built package (`test/security/builtPackage.test.ts`, StRS-MDOKFSTUDIO-TRUST-014) walk no path in full and accept none. The acceptance coverage mode of okfreq is not switched in this round.
- Changed (`proposed`, verification notes and markers): `test/security/builtPackage.test.ts` carries `@tests_req SwRS-MDOKFSTUDIO-TRUST-092#S1` and `#S2`; the verification notes of that requirement name it.

### Scenario markers of the clip pages tests (CR-504, after the restack)

- Changed (markers, no test and no requirement text changed): the nine `@tests_req SwRS-MDOKFSTUDIO-CORE-095` markers without a fragment in `test/site/siteClips.test.ts` (shipped documentation pages that play a feature clip as video, added by the changes below this one) name scenario S1. Reason: CR-504, a marker on a requirement that declares `scenarios:` needs a fragment.

### Scenarios and markers of the requirements main added (CR-504, after the rebase)

- Changed (scenario headings and `scenarios:`, all `proposed`, no scenario text or normative text changed): the scenario blocks that main added without an id are numbered and moved after the last numbered one: SwRS-MDOKFSTUDIO-DIAG-121 S4, SwRS-MDOKFSTUDIO-DIAG-123 S4 to S6, SwRS-MDOKFSTUDIO-LAYOUT-023 S8. SwRS-MDOKFSTUDIO-CORE-096, added by main, declares S1 to S5 in heading order.
- Changed (markers, no test changed): the `@tests_req` markers of main's tests for SwRS-MDOKFSTUDIO-DIAG-009, DIAG-121, DIAG-123, DIAG-128, LAYOUT-023 and CORE-096 name the scenario the test checks. A test that checks no declared scenario has its marker removed (a rule of the chart view cache, the place of the hover box, a chart input binding, the chart runtime, a Mermaid figure that is not a code block, the markup and the escaping of the gallery page). The DIAG-123 S2 line of the chart error style test is removed: that test checks no redraw on a theme change.

## 2026-11-25

### StRS paths and SwRS scenarios on okfreq 0.18 (CR-504, first layer)

- Bumped okf-schema to 0.18.1 and the bundle schemas to its declarations (`scenarios:`, `accepted_in_files`, the StRS acceptance waiver fields); `markers.accepts` is `@accepts_req` and `accepted_in_files` is a generated field. `strs_test_coverage_mode` is unchanged (`linked-swrs-and-validation-test`).
- Added (`proposed`): SwRS-MDOKFSTUDIO-CORE-097 (the marker check reads the scenarios of every requirement and refuses an undeclared, missing or unexpected `#S<n>` fragment, an `@accepts_req` on the wrong bench or on a SwRS, and a `@tests_req` StRS marker under `test/integration/`), derived from StRS-MDOKFSTUDIO-CORE-007. Reason: CR-504; the new-mode fragment rules are enforced while the bundle is still in the old mode.

### Scenarios declared on okfreq 0.18 (CR-504, second layer)

- Changed (all 16 groups): every live requirement that is not exempt declares `scenarios:` (`id: S<n>` and a `title`). A SwRS scenario heading is `### Scenario S<n> (<kind>): <title>`; a StRS path heading is `#### Path S<n>: <title>`; the ids follow the heading order. The titles come from the existing headings (Q24, Q31, Q38 agreements; D2 to D4), a requirement without a heading gets `S1` from its body. The wording of the behaviour is not changed.
- Changed: the `approved_at` field of the 15 approved StRS is set to 2026-11-25T15:37:43+01:00 (`approved_by` kept), as the 0.18 schema asks; their text is not changed.
- Added: `### Main paths` and `scenarios:` for StRS-MDOKFSTUDIO-BLOCK-027 (copy a selection verbatim; copy a selection that an edge cuts inside a construct), StRS-MDOKFSTUDIO-TRUST-012 (read a text of the preview; find the Studio in the Extensions view) and StRS-MDOKFSTUDIO-TRUST-014 (install and package from pinned dependencies). They state what the extension does today and cite only SwRS that derive from the StRS. Reason: CR-504, D6; the StRS had no path. Round 3: TRUST-014 first had a second path (lint and draw the use case diagrams) citing SwRS CORE-090 and CORE-087; it does not fit a StRS about pinned dependencies and the package, so the path and its scenario are removed and the StRS says in its rationale that those two SwRS are build-time checks no path cites.
- Changed (markers, no requirement text): every `@tests_req SwRS-...` marker of these groups names its scenario (`#S<n>`, one marker per line). A first pass chose the scenario by a keyword match between the scenario titles and the test, with `S1` when nothing matched. Round 3 of CR-504 re-read 486 of the weakest matches (the test, against the scenario titles): 142 were kept, 206 moved to the scenario the test exercises, and 136 had no fragment line left because the test checks no declared scenario (the marker block is removed; the SwRS keeps its other markers, and the scenarios left with no marker are listed in the CR evidence as uncovered). The matches that were not flagged weak (a SwRS whose scenarios are only the generic "Nominal case" and "Boundary cases") were not re-read. The two exempt SwRS (TRUST-070, TRUST-075) keep fragmentless markers and declare no scenario.
- Changed (markers): each `@tests_req StRS-...` marker of these groups was sorted. A path walked in real VS Code became `@accepts_req StRS-...#S<n>` (or `@tests_req` for a path walked on the simulated bench; StRS-MDOKFSTUDIO-TRUST-014 is accepted under `test/security`, D7). A snapshot, a partial path or a duplicate of a SwRS marker was removed; its SwRS markers stay. `strsTestsInIntegration` shrank accordingly in `scripts/marker-baseline.json`.
- Changed (metadata only): SwRS-MDOKFSTUDIO-LIFE-174, LIFE-182, LIFE-183, LIFE-184 and LIFE-185, archived by CR-477, get a specific `exemption_reason` (the generic "Archived. Another requirement specifies this behaviour" text is gone). SwRS-MDOKFSTUDIO-CORE-097 scenario headings use the `Scenario S<n>` form.
- Owner note (SwRS-MDOKFSTUDIO-CORE-097, added by the first layer of this CR and still `proposed`): it is a new requirement written by the agent, not one you reviewed. It sets the marker rules above (fragment declared, required or unexpected; `@accepts_req` placement; no StRS `@tests_req` under `test/integration/`; at most three IDs per marker block). Please read it before the pull request is merged.

- Changed (round 3, tooling and docs): the requirements viewer shows the scenario id (`S<n>`) beside each scenario and the path id in the path legend and headings, and reads a `#### Path S<n>:` heading (it had read the id as part of the title); `scripts/check-marker-companions.mjs` also refuses an `@implements_req` with a fragment (`implements-fragment`); the mutation report reads `@tests_req <ID>#S<n>` markers; the project guidelines gain "Scenario and path markers" and use `#### Path S<n>:` in the format.
- Changed (round 4, viewer, trace and skills): SwRS-MDOKFSTUDIO-CORE-069 gains scenarios S5 (the cards "StRS paths tested", "StRS paths accepted", "StRS covered" and "SwRS scenarios tested", and the area columns "Paths tested" and "Paths accepted", replacing the card "StRS with a stakeholder validation test") and S6 (no trace file: the counts of declared paths and scenarios stay, the tested and accepted counts read n/a); SwRS-MDOKFSTUDIO-CORE-080 gains S3 (a use case page lists each path with its tested and accepted files) and S4 (a waived path shows the waiver and its reason); SwRS-MDOKFSTUDIO-CORE-082 gains S5 (a behaviour page lists the tests of each scenario and marks an untested one "missing"). All three are `proposed`, no approved requirement is touched. The viewer reads `scenarios:` and `out/reports/requirements/requirements-trace.json` (`okfreq trace requirements --json`, `scenario_markers` by id and fragment), which `just requirements-report` and `just requirements-report-json` now write. Skills `.agents/skills/okfreq` and `okfreq-gardening` and `requirements/guidelines/requirements.guidelines.md` are refreshed from okf-schema 0.18.1 (`okfreq install-skills`, `okfreq init`); `okfreq-baseline.guidelines.md` matches no okf-schema file and is left as is; the skill gains a "Studio benches" note and CONTRIBUTING the bench convention (Q28, D7). `requirements/guidelines/project.guidelines.md` gains the sections "Benches" (Q28, the D7 exceptions; the acceptance layout is added by the acceptance CR) and "Scenarios of a SwRS" (its heading form overrides the one of the shared guideline), and "Main paths of a StRS" shows the `scenarios:` block; the skill note points to "Benches". No requirement changed by this.
- Changed (round 5, inspection fixes): the statements, frontmatter descriptions and verification notes of SwRS-MDOKFSTUDIO-CORE-069, CORE-080 and CORE-082 now cover the scenarios added in round 4 and name their tests. SwRS-MDOKFSTUDIO-CORE-080 S3 says what a use case page shows without a trace file, and S4 that a waived path shows its reason with or without one: the viewer showed the badge without the reason when the trace file was missing, now fixed, with the test "a waived StRS shows the waiver and its reason on each path without a trace file". All three are `proposed`, no approved requirement is touched. The hint of the use case page names the acceptance outside VS Code (the release, the site, the built VSIX), and CONTRIBUTING says that a `@tests_req` or `@accepts_req` needs a fragment on a declaring target and has none on another. `requirements/guidelines/project.guidelines.md` ("Main paths of a StRS") no longer limits a StRS to three paths nor lets one have no section: every in-force StRS has at least one path (all 95 do; StRS-MDOKFSTUDIO-LIFE-023 has four).
- Changed (round 6, verification fixes): SwRS-MDOKFSTUDIO-CORE-097 states the `implements-fragment` rule in its normative text and frontmatter description, with the new scenario S7 (refusal: "An implementation marker names a scenario"); its test in `test/build/checkMarkers.test.ts` is marked `#S7` (it was `#S3`, which is about a missing or unexpected fragment). The check already refused it; no code changed. It stays `proposed`, no approved requirement is touched.
- Changed (rounds 6 and 7, markers, no requirement text): the StRS marker sort was redone, each test read against the declared path. A StRS marker stays only where the test walks that whole path (every step through the product, every named outcome asserted; in doubt it is removed): `@tests_req StRS-...#S<n>` on the simulated bench, `@accepts_req StRS-...#S<n>` under `test/integration/`. Round 6 restored markers on simulated walks; round 7 re-read all 109 marker lines then kept or restored, removed 83 and kept 26 (19 `@accepts_req`, 7 `@tests_req`), which cover 23 of the 156 declared paths. No StRS is accepted outside `test/integration/` any more, so the marker bullet above saying StRS-MDOKFSTUDIO-TRUST-014 is accepted under `test/security` no longer holds (the D7 allow-list itself is unchanged). This sort leaves the SwRS markers as they were; `scripts/marker-baseline.json` is lowered for the files whose marker blocks got shorter.

### Retired SwRS are exempt from markers

- Changed (metadata only, no body text): 97 retired SwRS (92 superseded, 5 deprecated) that were not exempt get `annotation_exemption: true` and an `exemption_reason` in the existing form (`Superseded by SwRS-...; no marker expected.` or `Archived. ...`). Reason: CR-504, D5; okfreq counts every non-exempt SwRS as a coverage target of its StRS whatever its lifecycle, against the project convention. None of the 97 is approved.

### Vega charts: live view with a hover detail (CR-503)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-DIAG-123 (a chart is a live SVG view, no image; a hover box lists the fields of the mark: Vega-Lite by default, a full Vega chart only where its spec encodes a tooltip, none for `"tooltip": null`; no event binding), DIAG-009 (a detached chart view of the same source and theme is shown again, 16 views, finalized only when detached), DIAG-128 (an exported chart is its inline SVG with local gradient references, no hover box, no script), StRS-MDOKFSTUDIO-DIAG-015 (Path 1 step 3 wording)
- Reason: the owner wants to read the value under a chart mark; the picture was a static image; verified by the real-window scenario `live-chart` (test/integration/realInput/liveChart.ts, DIAG-123 verification notes)

### Vega charts: readable text, no Chart source in the preview (CR-502)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-DIAG-123 (legend, axis and title sizes follow the body text size, discrete x labels horizontal, subtitle in the label colour, a spec's own config wins; the error message is "Unable to render the chart." and no Chart source is shown in the preview), DIAG-121 (the preview hides the collapsed Chart source section and the HTML export shows it, closed), StRS-MDOKFSTUDIO-DIAG-015 (Path 1 step 1 wording)
- Reason: the owner found the chart text too small, legends first, and the source section repeats the document in the preview

### Gallery: a stable link for each screenshot (CR-506)

- Added (`proposed`): SwRS-MDOKFSTUDIO-CORE-096 (each screenshot of the site gallery has its own stable URL, `gallery.html#<capture id>`), derived from StRS-MDOKFSTUDIO-CORE-008
- Reason: a screenshot of the gallery could not be linked, bookmarked or reloaded, and Back left the gallery

### Auto width: a code block fits its longest line (CR-508)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-LAYOUT-023 (in Auto a code block is widened until its longest line fits, its border and a caption bar included; an overflowing code block has no 1 px tolerance; nested code blocks stay a Known issue)
- Reason: the measure used `scrollWidth`, which leaves out the borders while the breakout sets the border box, so a widened code block kept a 2 px scroll bar (and an overflow of up to 3 px was not widened); a captioned code block overflows inside its `pre`, so its figure never broke out
- Tests: test/page/runtimePageControls.test.ts (T10b code block cases), test/page/codeBlockBreakout.test.ts (real browser)

## 2026-11-24

### Site: feature clips play as video

- Added (`proposed`): SwRS-MDOKFSTUDIO-CORE-095 (the published site plays a feature clip as a looping video where a page shows its GIF), derived from StRS-MDOKFSTUDIO-CORE-008
- Reason: CR-482; the feature clip kit and its first clip, the raw copy with `balanceEdges` on

### Raw copy: edge balancing (opt-in)

- Added (`proposed`): SwRS-MDOKFSTUDIO-BLOCK-278 (the opt-in setting `preview.rawCopy.balanceEdges`), BLOCK-279 (inline constructs), BLOCK-280 (containers), BLOCK-281 (code blocks), BLOCK-282 (tables), BLOCK-283 (list items), BLOCK-284 (headings), BLOCK-285 (definitions, HTML blocks, footnote definitions), BLOCK-286 (an unplaced edge snaps to its element)
- Changed (`proposed`): SwRS-MDOKFSTUDIO-BLOCK-272 (an unplaced edge no longer leaves the copy native), BLOCK-273 (adds nothing at an edge while the setting is off; on, see BLOCK-278)
- Reason: CR-481; the cut stays verbatim by default and a writer opts in to a balanced copy
- Code block line numbers no longer count as page chrome in the raw copy, so an edge in a code block is placed (setting off or on)

### Open Studio at a searched line (CR-483)

- Added (`proposed`): SwRS-MDOKFSTUDIO-LIFE-196 (a link, Back or Next from a Studio tab opens the target at its line or anchor and reveals a Studio tab open in any group), LIFE-197 (the history of a link followed from a Studio tab: shared with a created tab, appended to an existing one, nothing for a text editor), LIFE-198 (the command Open in Studio at This Line opens a Studio tab at the caret's line and keeps the text tab). Changed: SwRS-MDOKFSTUDIO-LIFE-181 (any session, not only the side preview, holds a requested line), SwRS-MDOKFSTUDIO-TOOLBAR-059 (Studio tab rule in the refusal rows), StRS-MDOKFSTUDIO-LIFE-023 (title, statement, rationale). Reason: a link or Back in a Studio tab lost its line, and the reader had no explicit way to open Studio at a line.

### Raw copy of a selection (CR-480)

- Added (`proposed`): StRS-MDOKFSTUDIO-BLOCK-027 (a reader copies a selection as the exact Markdown under it), SwRS-MDOKFSTUDIO-BLOCK-271 (the host gives the page the source text of the render), BLOCK-272 (scope and native cases), BLOCK-273 (edge mapping and verbatim cut), BLOCK-274 (generated and included blocks whole), BLOCK-275 (Select all copies the whole source), BLOCK-276 (no chrome, no old side), BLOCK-277 (text/plain and text/html). Changed: SwRS-MDOKFSTUDIO-BLOCK-166 refusal row and StRS-MDOKFSTUDIO-BLOCK-016 constraint (a native selection is copied by the raw copy). Reason: Ctrl+C of a selection gave the rendered text, not the Markdown under it.

## 2026-11-23

### One blank-line block per extra blank line (CR-476)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-BLOCK-266 (each shown blank line is one blank-line block: N-1 between two blocks, every line at the end of the body, at line 1 and in a body of only blank lines; quote runs never show their first line), BLOCK-267 (arrows stop on each block), BLOCK-268 (the text replaces that one line, a separator only where needed), BLOCK-269 (Delete removes that one line; selection after it), BLOCK-265 and BLOCK-004 scenarios. StRS-MDOKFSTUDIO-BLOCK-011 amended (Path 3) and approved. Reason: a run of six blank lines showed one block and a delete removed all of them.

### Open Preview and Refresh Preview complete once the page shows the document (CR-479 heavy-red)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-LIFE-003 (scenarios "First preview" and "The shown document again": the command completes once the page shows the rendered document, not while it holds the pending status page; "Another document" is unchanged), SwRS-MDOKFSTUDIO-LIFE-032 (Refresh Preview, scenario "Dirty buffer": same sentence) and SwRS-MDOKFSTUDIO-LIFE-127 (restored panel, scenario "Restore of a saved reading place": same sentence). Reason: since the async show of a finished render (20b12216) the commands resolved before the page was assigned. No new StRS.

### Every final save ends (CR-475)

- Added (`proposed`): SwRS-MDOKFSTUDIO-BLOCK-270 (every final save ends in a closed editor or an error that gives the text back). Changed (`proposed`): SwRS-MDOKFSTUDIO-BLOCK-053 (Cancel and Escape close the editor during a final save), BLOCK-216 (the text comes back after a failed or crossed save, the Copy text warning), BLOCK-191 (the detached host edit), BLOCK-041 (no gesture while an edit is in flight), TABLE-025 (cell editors), FMEDIT-019 (an unchanged frontmatter save closes the editor); StRS-MDOKFSTUDIO-BLOCK-006 wording. Reason: an editor could stay on "Saving Markdown..." for good.

### The opening watcher is removed: the raw text stays text (CR-477)

- Added (`proposed`): SwRS-MDOKFSTUDIO-LIFE-195 (the `*.md` editor association is restored once from the retired setting `open.markdownFilesInStudio`, in the user and the workspace scope, association first and the retired settings removed after, silently). It supersedes SwRS-MDOKFSTUDIO-LIFE-175.
- Archived: SwRS-MDOKFSTUDIO-LIFE-174 (the Opening Files settings), LIFE-182 (links inside Studio open Studio at the line), LIFE-183 (Studio put in place of the text tab), LIFE-184 (the nine rules of the opening decision), LIFE-185 (the opening watcher). Superseded: SwRS-MDOKFSTUDIO-LIFE-175 by LIFE-195.
- Changed (all `proposed`): SwRS-MDOKFSTUDIO-LIFE-176 (the shipped list of introductions is empty), LIFE-177 (Open as Text no longer records the text editor as opened by Studio; the text editor is never replaced), LIFE-181 (the requested line belongs to the side preview only), LIFE-186 (file `studioSelections.ts`), LIFE-189 and LIFE-191 (wording), LIFE-001 (the restore of the association), LIFE-156 (five groups), StRS-MDOKFSTUDIO-LIFE-023 (new title, statement and paths: the line of a jump marked in the side preview, the raw text on request, the restore) and StRS-MDOKFSTUDIO-LIFE-001 (the association of VS Code makes Studio the default editor). No `approved` requirement is touched.
- Reason: the watcher closed a text tab opened on purpose ("Open With... > Text Editor") and put Studio in its place; the extension no longer replaces any editor, and opening every Markdown file in Studio goes back to `workbench.editorAssociations` (since 1.11.0 the setting was the way).

### A blank-lines block's editor closes after its final save (CR-474, issue #485)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-BLOCK-268 (the editor of a blank-lines block stays open across an autosave re-render and closes on the render that follows its final save; new scenario "Done closes the editor"). Reason: after Done the editor stayed on "Saving Markdown…" because the content patch kept it open. No new StRS.

### Commit of each changelog line (CR-473)

- Added (`proposed`): SwRS-MDOKFSTUDIO-CORE-094 (the release script adds to each line of `## Unreleased` the short SHA-1 of the commit on the base that added it, first in the line's reference group; it writes nothing when a commit is not on the base, unless `--skip-missing` leaves that line alone, or when the file has uncommitted changes). Derives from StRS-MDOKFSTUDIO-CORE-007. No existing requirement changed.

### Frontmatter file lookups behind the async FileSystem port (CR-468)

- Changed (no requirement text): code and tests of SwRS-MDOKFSTUDIO-FMSCHEMA-055 (the stem index) and FMSCHEMA-063 (link resolution) now read files through an async core port satisfied by `host.files`; behaviour is unchanged. New tests added to their `tested_in_files`. No new StRS or SwRS.

### PlantUML jar through the ProcessRunner port (CR-470)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-DIAG-089 (the JAR pipeline runs through the host process runner; a host without process capability reports the diagrams unavailable, and the session falls back to the built-in engine). Reason: `plantUmlRenderer.ts` no longer imports `child_process` and `fs`; behaviour and messages in VS Code are unchanged. No new StRS.
- Coverage: SwRS-MDOKFSTUDIO-DIAG-084 and DIAG-097 are now also tested at the node runner (`test/node-services/processRunner.test.ts`: process-group kill, output caps); the `ProcessRunner` port gains `maxStdoutBytes` and `maxStderrChars`.

## 2026-11-22

### Dropdown directive content (CR-465)

- Changed (`proposed`): SwRS-MDOKFSTUDIO-MYST-006 (a `{dropdown}` directive, colon or backtick fence, renders like a dropdown admonition: summary title or Details, body kept, closed unless `:open:`, mapped from opening to closing fence). Reason: the body of a `{dropdown}` was lost in the preview. No new StRS.

## 2026-11-21

### Change bar tooltip (CR-463)

- Added (proposed): SwRS-MDOKFSTUDIO-REVIEW-220 (hovering a green change bar itself shows a tooltip in the page's tooltip style, Changed lines 12–14 since last commit or Changed line 12 since last commit, from the source lines of the block that meet the changed ranges; nothing over the block away from the bar, with the bars hidden by the Diff button, or in edit mode). Derives from StRS-MDOKFSTUDIO-REVIEW-017 (a new option in its path 1); relates to REVIEW-207 and REVIEW-214. Round 2: added (proposed) SwRS-MDOKFSTUDIO-REVIEW-221 (a red removed-lines marker between the blocks around lines removed with nothing in their place, tooltip Removed lines 12–14 since last commit, hidden with Diff off and in edit mode) and SwRS-MDOKFSTUDIO-REVIEW-222 (a click on a bar or marker shows the side-by-side diff card of that block only, a second click or Escape closes it; the page asks the host for the baseline once). Both derive from StRS-MDOKFSTUDIO-REVIEW-017; REVIEW-220 relates to them. The tooltip bubble moved above the bar so it no longer covers the first line. No existing SwRS changed.

### Blank runs inside quotes and containers (CR-462)

- Changed (all `proposed`): SwRS-MDOKFSTUDIO-BLOCK-266 (a run of empty quote lines inside a quote, an alert, an admonition, a definition or a footnote is a blank run shown as a blank-lines block; a fence, an HTML block and a table still show none), BLOCK-268 (a block written in such a run keeps the quote markers or takes the container's indent; the host checks a `containerLine`), BLOCK-269 (removing a quote run keeps its first line byte for byte and the final line break).
- Reason: a run inside a quote or an admonition was invisible and could not be edited from the preview. No new StRS.

### Line marker precision (CR-457)

- Added (proposed): SwRS-MDOKFSTUDIO-LIFE-192 (the line marker marks the table row of the line, the header row for the delimiter line), LIFE-193 (the line marker shows the hidden tabs that hold the line, outermost first, the way a click does, and marks the exact line), LIFE-194 (the line marker marks the front matter property row of the line and expands a collapsed properties table for a property line only).
- Changed (all `proposed`): SwRS-MDOKFSTUDIO-LIFE-178 (the top of the enclosing block no longer covers a pipe table row, a tab item or the front matter; the code rule is "a code block itself"), LIFE-179 (boundary rows: another tab shown, the properties table collapsed by the reader), LIFE-180 (boundary rows: table row, delimiter line, property row and tab-panel line in edit mode), MYST-098 (the content of a tab item carries marker lines; a click still edits the whole item), MYST-099 (the marker selects a tab the way a click does; after a patch each set shows the later of its own and its group's choice), FMSCHEMA-090 (a requested property line expands a collapsed table, any other line leaves it collapsed).
- Reason: the marker sat at the top of the table, of the whole tab item and of the front matter, and a line in a hidden tab marked a wrong place.

### Side preview: multi-file diff and merge editor not followed (CR-461)

- Changed: SwRS-MDOKFSTUDIO-LIFE-026 (a scenario and a known limit: the multi-file diff editor and the merge editor are not followed, because the VS Code API gives them no tab input class). Documentation only, no code change.

### Diff scroll tests (CR-460)

- Tests only, no behaviour change: SwRS-MDOKFSTUDIO-LIFE-003 and LIFE-100 gain a real-window test (`test/integration/diffPreviewScroll.test.ts`: inline diff scroll follows; a staged-like diff with no file side previews the working-tree file and moves no scroll) and a host test of the staged-like no-scroll rule. No new SwRS.

### Impossible comment date refused (CR-459)

- Changed: SwRS-MDOKFSTUDIO-REVIEW-004 (a creation date naming a day that does not exist in its month, such as 2026-02-30, or 2026-02-29 in a non-leap year, rejects the whole sidecar like any other bad date); the parser used to accept it because Date.parse rolls the day over. No new StRS.

### Side preview jump marker (CR-456)

- Added (proposed): SwRS-MDOKFSTUDIO-LIFE-186 (the host tells a jump from a cursor move: a Command selection with one range that Studio did not ask for), LIFE-187 (the side preview that follows the editor marks the line of a jump, keyed by document, within 5 seconds, visible page only), LIFE-188 (the scroll of a jump follows the anchor setting: if-off-screen or reading line), LIFE-189 (the marker goes on an edit from the text editor or a switch of file), LIFE-190 (a cursor move never marks), LIFE-191 (a link or Back and Next followed in the side preview marks its target line).
- Changed (all `proposed`): SwRS-MDOKFSTUDIO-LIFE-178 (the reveal takes an optional scroll mode; if-off-screen scrolls only when the line is off screen), LIFE-181 (the requested line belongs to a document and an age, is posted only to a visible page showing that document within the window, and takes the anchor except in if-off-screen mode), LIFE-184 (the rule 6 row says the side preview marks the line), LIFE-185 (the watcher reads jumps from the host jump signal; behaviour unchanged), StRS-MDOKFSTUDIO-LIFE-023 (a main path: with the side preview open the text editor goes to the line and the side preview marks it).
- Reason: one definition of a jump for the opening watcher and the side preview; the real-window trial J1 (VS Code on Linux) recorded only the search click as a command move with one selection; cursorDown, cursorBottom, selectAll, an API selection and Go Back gave no selection change, and Go to Symbol, F3 and F8 were not driven (docs table updated).

### Side preview next to a text diff (CR-455)

- Changed: SwRS-MDOKFSTUDIO-LIFE-003 (Open Preview to Side works from a text diff: the real file of the diff is previewed, no text editor opens, the editor-title button is offered on the text diff editor, a staged diff uses the working-tree file as a stand-in); SwRS-MDOKFSTUDIO-LIFE-026 (a text diff that becomes active switches the following preview to its real file); SwRS-MDOKFSTUDIO-LIFE-100 (the diff side of the file scheme scrolls the preview, the git or virtual side never does); SwRS-MDOKFSTUDIO-LIFE-108 (a reveal from the preview targets the diff's file side only).

### Requirements viewer full IDs and ID search (CR-458)

- Added: SwRS-MDOKFSTUDIO-CORE-092 (the search finds a requirement by its full ID, short ID or bare number, in any case and with or without leading zeros; the ID matches come first and Enter opens the first) and SwRS-MDOKFSTUDIO-CORE-093 (every requirement of a use case or behaviour page is named by its full ID: eyebrow, tab title, share title, crumbs, pager name and links), both proposed and deriving from StRS-MDOKFSTUDIO-CORE-008.
- Changed: SwRS-MDOKFSTUDIO-CORE-085 (the share title of a use case is `Use case <full ID>: <title>` and of a behaviour `Behaviour <full ID>: <title>`, no longer the title then the ID); SwRS-MDOKFSTUDIO-CORE-084 (a use case or behaviour entry of the search index carries the full ID, shown in its result line).

### Blank-lines blocks inside lists (CR-448)

- Changed: SwRS-MDOKFSTUDIO-BLOCK-266 (a run between two items of a list or inside a list item is shown in the item that holds it; nothing is shown inside a fence, a directive, an HTML block, a table, a quote, an alert, an admonition, or a folded or included list); SwRS-MDOKFSTUDIO-BLOCK-267 (the arrows, Shift+Arrow and a click inside a list); SwRS-MDOKFSTUDIO-BLOCK-268 (a block typed or pasted inside a list takes the content indent, or the item indent for a sibling item; the host refuses an item line that is no list item line); SwRS-MDOKFSTUDIO-BLOCK-269 (a removal inside a list keeps one list and selects it).
- Reason: CR-444's SwRS said runs inside lists show nothing. No new StRS.

### Copy, cut and paste on a list followed by blank lines (CR-447)

- Changed: SwRS-MDOKFSTUDIO-BLOCK-166 and SwRS-MDOKFSTUDIO-BLOCK-169 (copy and cut drop the trailing CommonMark blank lines of a range, spaces and tabs only, before they plan; a no-break-space line is still refused); SwRS-MDOKFSTUDIO-BLOCK-174 (paste accepts the blank line that ends a list and inserts after the block, reusing the blank lines already there); SwRS-MDOKFSTUDIO-BLOCK-124 (the refusals of a blank-ended copy or cut and of a blank paste anchor are narrowed to the cases that remain).

### Real-window paste-url and drop-files join the default stress plan (CR-454)

- Changed: no SwRS. The `paste-url` and `drop-files` real-window steps run in every default round of `just ci-stress`, which defaults to 11 rounds of 21 scenarios instead of 12 of 19; their fixed 700 ms and 400 ms pauses became waits on a state the page reports, and each prints a failure trace in the CI log. The reds seen on CI (runs 44647675614, 44690391950, 44715893690) were the stored edit mode wait that e05f0b51 removed, and about 20 heavy runs since then never failed at either step.

### Mutation campaign on src/core: tests for the holes (CR-450, round 3)

- Changed (tests only, no requirement text): SwRS-MDOKFSTUDIO-BLOCK-042, FMEDIT-043, FMSCHEMA-046, FMSCHEMA-055, FMSCHEMA-067, FMSCHEMA-084, LIFE-094, LIFE-119, LIFE-183, MYST-038, MYST-045, MYST-066, PALETTE-192, PALETTE-196, PALETTE-217, PALETTE-229, REVIEW-001, REVIEW-004, REVIEW-009, REVIEW-167, REVIEW-186, TOOLBAR-059, TOOLBAR-090, TOOLBAR-102 and TRUST-059 gained tests (19 `*.holes.test.ts` files in `test/core`) that kill surviving mutants of their modules.

### Open Studio at a searched line: real VS Code trials and known limits (CR-445, round 4)

- Changed: SwRS-MDOKFSTUDIO-LIFE-185 (the jump is a selection change of kind Command, trial T2; the wait for the editor ends after 3 s or on close; the activation opening is never replaced, trial T11 not automated); SwRS-MDOKFSTUDIO-LIFE-184 (rule 5 keeps a plain opening reopened as text; a jump right after a Studio tab closed is a jump, trial T13; known limits T4 and T3d).

### Open Studio at a searched line: the opening policy and watcher, the marker's rounds (CR-445, round 3)

- Added: SwRS-MDOKFSTUDIO-LIFE-184 (the nine ordered rules of the opening policy) and SwRS-MDOKFSTUDIO-LIFE-185 (the opening watcher: reads the line from the editor selection, waits for the editor association migration, never replaces a tab present at start), both proposed and deriving from StRS-MDOKFSTUDIO-LIFE-023.
- Changed: SwRS-MDOKFSTUDIO-LIFE-183 (recency of the Studio tabs is the order they became active, not an approximation; a host test); SwRS-MDOKFSTUDIO-LIFE-179 now also covers the marker going when an editor opens; Studio's own navigation starts from the reader's group.

### Open Studio at a searched line: the marker, the placement, Studio's own navigation (CR-445, round 2)

- Added: SwRS-MDOKFSTUDIO-LIFE-178 to 183 (proposed, derive from StRS-MDOKFSTUDIO-LIFE-023): the page marks a requested line with an arrow and a band and scrolls to it silently, the marker stays through scrolls and layout changes and goes on a pointer press, an edit or a new line, in edit mode it covers no handle, a requested line reaches the page once it is ready and wins over the restored reading place, link and history navigation from a Studio tab opens Studio at the target line, and the host reveals the right Studio tab or opens a new one.
- Changed: StRS-MDOKFSTUDIO-LIFE-023 (main paths 3 and 4: open at a searched line, follow a link inside Studio).

### Open Studio at a searched line: settings, migration, introductions, Open as Text, lazy services (CR-445, round 1)

- Added: StRS-MDOKFSTUDIO-LIFE-023 (proposed): a reader opens a Markdown file at a searched line and sees that line marked in Studio.
- Added: SwRS-MDOKFSTUDIO-LIFE-174 to 177 (proposed, derive from StRS-MDOKFSTUDIO-LIFE-023): the Opening Files settings group and its defaults, the once-per-scope migration of the `*.md` editor association to `open.markdownFilesInStudio`, the feature introductions with Show Feature Introductions Again, and Open as Text with the registry of the text editors Studio opened.
- Changed: SwRS-MDOKFSTUDIO-LIFE-001 (the Markdown language is the fifth activation event, and activation starts no preview service), SwRS-MDOKFSTUDIO-LIFE-004 and SwRS-MDOKFSTUDIO-CORE-001 (the engine warm-up runs with the first Studio preview), SwRS-MDOKFSTUDIO-LIFE-149 (vscodeHost.ts is the one source that writes a setting), SwRS-MDOKFSTUDIO-LIFE-156 (the group Opening Files, order 6), StRS-MDOKFSTUDIO-LIFE-001 (the default-editor and built-in-settings constraints).
- Not yet: the marker, the opening policy and the watcher (later rounds of the change) add their own SwRS and extend StRS-MDOKFSTUDIO-LIFE-023.

### Blank runs show as a reachable blank-lines block (CR-444)

- Added: SwRS-MDOKFSTUDIO-BLOCK-266 (proposed): edit mode shows each blank run as a blank-lines
  block from the host's hidden run list.
- Added: SwRS-MDOKFSTUDIO-BLOCK-267 (proposed): arrows, Enter and a click reach it; Delete needs
  the selection; it is out of ranges, moves and clipboard.
- Added: SwRS-MDOKFSTUDIO-BLOCK-268 (proposed): typing or pasting writes the block in place of the
  run in one edit; Cancel restores it; a stale run is refused.
- Added: SwRS-MDOKFSTUDIO-BLOCK-269 (proposed): removing a run keeps one separator.
- Sources: `src/core/mapping/blankRuns.ts`, `src/page/features/blankLines.ts`,
  `src/session/features/blockEdits.ts`, `src/session/features/sourceEdits.ts`.

### Share cards of the requirements viewer: one picture per category (CR-443)

- Changed: SwRS-MDOKFSTUDIO-CORE-085 (proposed): one picture for the index (`areas-card.png`) and one per feature category (`area-<areaId>.png`) instead of one per level; each page has its own share title and a description without inline-code backticks or link syntax (the user need whole, a rule cut at a word at 200 characters); `requirements.html` carries the tags of the index.
- Changed: SwRS-MDOKFSTUDIO-CORE-086: scenario "A social card" names the index and a category instead of a level.
- Sources: `test/site/socialCard.ts`, `test/site/requirementsViewer/cards.ts`, `shell.ts`, `pages.ts`, `write.ts`.
- Tests: `test/site/requirementsViewer/cards.test.ts`, `shareText.test.ts`, `write.test.ts`, `test/site/siteTheme.test.ts`.

### The use case path graph as a joined map (CR-441)

- Added: SwRS-MDOKFSTUDIO-CORE-091 (proposed, derives from StRS-MDOKFSTUDIO-CORE-008): Play on a use
  case map walks the steps of the chosen path in the colour of that path, with the dot following
  the step indexes of that path.
- Changed: SwRS-MDOKFSTUDIO-CORE-081 (proposed): the map is a joined SVG at its natural size (a
  shared state drawn once, one stroke per path on a shared step, a pill with the full ID and the
  test count, a line above the map, a legend, no overlap at 1280 px and 800 px). SwRS-MDOKFSTUDIO-CORE-080,
  -082 and -083 (proposed): a link to a requirement shows its full ID.
- Sources: `test/site/requirementsViewer/layout.ts`, `pages.ts`, `viewer.css`, `viewer.js`,
  `test/site/siteTheme.ts`.
- Tests: `test/site/requirementsViewer/metroMap.test.ts`, `metroMap.browser.test.ts`,
  `pages.test.ts`.

### The requirements viewer shows table scenarios, not empty columns (CR-440)

- Changed: SwRS-MDOKFSTUDIO-CORE-082 (proposed): two new scenarios (a table scenario shows its table;
  a scenario with steps, a note and a table shows them in source order) and verification notes. The
  normative sentence is unchanged; no other requirement file changes.
- Sources: `test/site/requirementsViewer/model.ts`, `test/site/requirementsViewer/pages.ts`,
  `test/site/requirementsViewer/viewer.css`, `test/site/requirementsViewer/home.ts`.
- Tests: `test/site/requirementsViewer/model.test.ts`, `test/site/requirementsViewer/pages.test.ts`,
  `test/site/requirementsViewer/home.test.ts`, `test/site/requirementsViewer/bundle.test.ts`.

### Empty blocks leave no blank lines, and a Delete block button (CR-439)

- Added: SwRS-MDOKFSTUDIO-BLOCK-264 (proposed): an emptied top-level block or list item is deleted
  with its separator when the writer commits it, in one edit before an autosave and two after.
- Added: SwRS-MDOKFSTUDIO-BLOCK-265 (proposed): Delete block (button and Delete or Backspace on a
  block selection), one edit and one undo step, an included block refused.
- Changed: SwRS-MDOKFSTUDIO-BLOCK-094 (proposed): leading blank lines of a new block are dropped
  and an insertion after a blank line writes one separator, not two.
- Changed: SwRS-MDOKFSTUDIO-BLOCK-127, -004 and -109 (proposed): scenario rows for the delete
  refusal, the keys, and the button beside the arrows.
- Sources: `src/core/mapping/insertion.ts`, `src/core/edits/sourceEdits.ts`,
  `src/session/features/blockEdits.ts`, `src/session/features/sourceEdits.ts`,
  `src/page/features/blockSelectionView.ts`, `src/page/modules/deleteBlockButton.ts`.

## 2026-11-20

### A block editor never stays on "Saving Markdown…" (CR-436)

- Added: SwRS-MDOKFSTUDIO-BLOCK-263 (proposed, derives from StRS-MDOKFSTUDIO-BLOCK-006): the page
  puts the text of the text box in the line endings of the source block before it compares or posts
  it (an unchanged CR LF block posts nothing and closes), and the host answers every final save that
  ends with nothing to render with `previewEditSource` `done`, which closes the editor.
- Changed: SwRS-MDOKFSTUDIO-BLOCK-234 (proposed): a block with mixed line endings now keeps the
  endings of the lines an edit leaves alone (the row said the text box content was written as it
  is); a verification note. The rest of the requirement is unchanged.
- Sources: `src/core/edits/lineEndings.ts`, `src/page/features/blockEditor.ts`,
  `src/page/features/blockSourceEditor.ts`, `src/session/features/blockEdits.ts`,
  `src/core/protocol/hostToPage.ts`.
- Tests: `test/page/runtimeBlockEditorLineEndings.test.ts`, `test/host/editLineEndings.test.ts`,
  `test/core/edits/matchLineEndings.test.ts`, `test/integration/realInput/lineEndingLeave.ts`.

### Line-ending fixtures and byte-preservation tests (CR-435)

- Changed: SwRS-MDOKFSTUDIO-BLOCK-234: new scenario "A save on a real CRLF, LF or mixed file changes the block only", tested on real fixture files (test/fixtures/markdown-line-endings/) kept byte for byte by `-text` rules in .gitattributes. No behaviour change.

### Five code and SwRS mismatches of CR-347 settled (CR-431)

- Changed: SwRS-MDOKFSTUDIO-CORE-010: the code is right. "Raw HTML" is an HTML block or an HTML tag
  itself; text between two inline tags is converted like any text (new row in the refusal table;
  known issue removed; normative sentence unchanged).
- Changed: SwRS-MDOKFSTUDIO-CORE-025: the SwRS is right, the code was wrong. A failed render with no
  message (undefined, null, an Error with an empty message) now shows "The render failed." (error
  page) or "The latest render failed." (stale page) instead of "undefined"; a thrown string keeps
  its text. Known issue removed.
- Changed: SwRS-MDOKFSTUDIO-DIAG-005: the picture claim covers what the visual fixture draws (node
  fill, transparent background); the border, secondary and tertiary colours are checked as the
  values given to Mermaid. First known issue removed.
- Changed: SwRS-MDOKFSTUDIO-DIAG-009: Mermaid passes run one at a time, so a later theme is drawn
  only after the running pass ends; the replaced-key rule is stated for PlantUML and charts (normative
  change). The two Mermaid guards stay as defence, with a comment. Unreachable-guard known issue removed.
- Changed: SwRS-MDOKFSTUDIO-TRUST-042: an SVG `xlink:href` is treated like an HTML link (blocked: no
  href and the request in `data-sphinx-preview-navigation`; allowed: address kept and the attribute
  set, the host routes the click). Known issue removed; no behaviour change.
- Sources: `src/core/render/renderPipeline.ts`, `src/session/features/rendering.ts`,
  `src/session/previewManager.ts`, `src/page/modules/mermaidPreview.ts`,
  `src/core/security/html-sanitizer.ts` (comments only).
- Tests: `test/core/render/renderReq.coreRows.requirements.test.ts`,
  `test/host/coreReq.requirements.test.ts`, `test/page/modules/mermaidPreviewEntry.test.ts`,
  `test/security/trustReq.pageBuild.requirements.test.ts`.

### List item handles

- Added: SwRS-MDOKFSTUDIO-BLOCK-262 (proposed, derives from StRS-MDOKFSTUDIO-BLOCK-014): in edit
  mode a handle left of each list item moves it among its siblings by a drag or Alt+Up or Alt+Down,
  with its sub-items and blocks, as one edit; ordered lists keep their numbers; lists in quotes,
  alerts and admonitions keep their prefixes and show their handles outside the outermost box.
- Changed: StRS-MDOKFSTUDIO-BLOCK-014 (proposed): the list items in its intent and constraints, and
  a main path "Move a list item" citing SwRS-MDOKFSTUDIO-BLOCK-262.
- Sources: `src/page/features/listItemMove.ts`, `src/page/modules/listItemMove.ts`,
  `src/page/features/mappedBlocks.ts`, `src/page/features/editMode.ts`,
  `src/page/features/pageInput.ts`, `src/core/preview/styles/editModeStyles.ts`.
- Tests: `test/page/modules/listItemMove.test.ts`, `test/page/runtimeListItemMove.test.ts`,
  `test/session/listItemRange.test.ts`, `test/core/preview/listItemHandleStyles.test.ts`,
  `test/integration/listItemMoves.ts`, `test/visual/listItemHandleScenarios.ts`,
  `test/visual/capture_list_item_handles.py`.
- Commands: `just requirements-update` (1 index updated, then 0), `just check-markers` (406
  in-force SwRS marked), `just requirements-lint` (0 changes, main paths: 92 StRS checked, 581 SwRS
  citations, all valid; use case diagrams: 93 StRS checked, all parse).

### Use case diagrams parsed at the requirements lint (CR-429)

- Added: SwRS-MDOKFSTUDIO-CORE-090 (proposed, derives from StRS-MDOKFSTUDIO-TRUST-014): the
  requirements lint parses the use case diagram of every StRS with the project's Mermaid and fails
  naming the file, the line, the StRS id and Mermaid's message for each diagram that does not parse.
- Sources: `scripts/check-use-case-diagrams.mjs`, `package.json` (`check:diagrams`), `justfile`
  (`requirements-lint`).
- Tests: `test/build/checkUseCaseDiagrams.test.ts`.

### Real-window test flakes (CR-425)

- Changed: SwRS-MDOKFSTUDIO-PALETTE-264 Method no longer says the paste-url scenario waits until the
  workspace remembers edit mode off (the wait was a race in the test and is gone from paste-url,
  drop-files and find-in-preview). SwRS-MDOKFSTUDIO-BLOCK-058 gains a Known issue: the
  `checkbox-toggle` hang after `stock-coexistence`, what the CI dumps prove and do not.
- Sources: none (test-only change).
- Tests: `test/integration/pasteUrl.test.ts`, `test/integration/checkboxToggle.test.ts`,
  `test/integration/previewEditing.test.ts`, `test/build/integrationEditModeRestore.test.ts`.

### Numref to a captionless figure or table, tested (CR-430)

- Changed: SwRS-MDOKFSTUDIO-MYST-019 verification notes only. The contradiction reported on 2026-11-18
  (garden myst, code-blocks, gfm: the `{numref}` scenario against an inert placeholder) was a numref to a
  heading label: the placeholder it showed is the one SwRS MYST-017 documents for that case, and it was
  read as if the numref targeted a captionless figure. A numref to a captionless figure or table already
  shows its number (Figure 1, Table 1), and is now tested. No normative change and no code change.
- Tests: `test/core/render/mystFeatures.test.ts`.

### Gallery and site on a heavy CI dispatch (CR-350)

- Changed: SwRS-MDOKFSTUDIO-CORE-076 says a heavy dispatch builds the gallery and the site unless
  `gallery` is false, and only when `integration` and `report` succeed (one Normative sentence, two
  rows in the failure and other events scenario).
- Sources: `.github/workflows/ci.yml`.
- Tests: `test/build/test_workflows.py`.

### A click on a list item edits that item; list items can be listed in the TOC

- Changed, re-approved by the owner (2026-11-20): StRS-MDOKFSTUDIO-BLOCK-003, whose constraint "A
  click on a list item edits the list that holds it" now reads "A click on a list item edits that
  item; a click on the list itself, outside its items, edits the whole list"; approved_by unchanged,
  approved_at (and verified.at, set by `just requirements-update`) 2026-11-20T09:41:00+01:00.
- Changed: StRS-MDOKFSTUDIO-TOOLBAR-006 (proposed): the statement and the h1 to h4 constraint
  cover the list items the column lists when the setting is on.
- Changed: SwRS-MDOKFSTUDIO-BLOCK-014 (a click on a list item opens that item only, on the range
  the renderer gives the item; the list itself, outside its items, opens the whole list; an
  ordered list keeps its numbers while an item is edited: the edited item is collapsed and
  invisible rather than `display: none`, so it still counts in the list's numbering, which a
  `counter-increment: list-item` on the editor did not do in Chromium) and SwRS-MDOKFSTUDIO-BLOCK-017 (the
  hover outlines the item, the list itself outlines the whole list).
- Changed: SwRS-MDOKFSTUDIO-BLOCK-079 gets the scenario "Items of a list and inner blocks": the
  arrows at the edge of an item editor, or of the editor of a block inside an item, go to the
  sibling item, then past the list; the editor of an admonition inner block keeps the arrow at its
  edges, as before. The arrow row moved there from BLOCK-014, and `adjacentMappedBlock` is marked
  BLOCK-079.
- Unchanged: SwRS-MDOKFSTUDIO-BLOCK-130. Cmd+Alt+Up/Down (Ctrl+Alt elsewhere) in a list item editor
  saves the item and moves the whole list, as the list's editor did; the editor reopens on the
  list. The owner chose this (2026-11-20); BLOCK-014 has no known issue about it any more. Its
  behaviour is unchanged; one Method line cites the new test of the chord in an item editor.
- Changed: SwRS-MDOKFSTUDIO-BLOCK-001 (the tidy-up row outlines the item, and cites the renamed
  hover test).
- Changed: SwRS-MDOKFSTUDIO-BLOCK-254 (ArrowRight goes from a selected list to its first item and
  from an item to its first block, ArrowLeft back up; Enter opens the selected list, item or block
  of an item on its own lines).
- Added: SwRS-MDOKFSTUDIO-TOOLBAR-138 (proposed; with the new setting `preview.listItemsInToc`, off
  by default, the TOC column lists the items of top-level lists by their first line cut to 80
  characters, one level below the heading before them, as leaves without a rail tick; the `[TOC]`
  list, the footnotes, table cells and hidden tab panels are left out; a test checks these
  exclusions on a page rendered by the real renderer; the item row carries no attribute of its own).
  Changed: SwRS-MDOKFSTUDIO-TOOLBAR-040 (related requirement only).
- Why: in documents that write each requirement as a list item, a chapter is one long list, so a
  click on one requirement opened every requirement of the chapter, and the TOC showed the
  headings only. The owner chose this behaviour for every list (PR 404): a click edits one item,
  the keyboard walks list, item and blocks like the inner blocks of an admonition, and the TOC
  option is opt-in.
- Tests: `test/session/listItemEditOpen.test.ts`, `test/page/blockReq.requirements.test.ts`,
  `test/page/runtimeStructuralNavigation.test.ts` (also the arrow at the edge of a block inside an
  item and of an admonition inner block), `test/page/runtimeBlockEditor.test.ts` (the hover
  now marks the item; the arrows at the edge of an item editor), `test/page/runtimeBlockMoves.test.ts`
  (the move chord in an item editor moves the whole list), `test/page/runtimeContentPatch.test.ts`,
  `test/session/alertBlockEditOpen.test.ts` (the other item opens on its own
  line), `test/page/modules/tocColumn.test.ts`, the configuration tests, the visual checks of
  block-editing/v06 and v12 (renamed `v12-list-item-opens-item-dark-460`; v12 also edits the second
  item of a four-item ordered list and reads the markers Chromium draws, 1., 3. and 4., from its
  accessibility tree, `test/visual/capture_list_numbers.py`) and the real-window hover of
  block-editing/r12.
- Verification (Windows, 2026-11-20): `just requirements-update` (1 index updated, 0 projections);
  `just check-markers` (404 in-force SwRS marked, 25 files on the marker baseline);
  `just requirements-lint` (1165 requirements, 0 errors, 26 warnings; 0 index, projection or
  coverage changes; 92 StRS, 578 SwRS citations, all valid); `just check` passed (unit: 4095 tests,
  4080 passed, 15 skipped, 0 failed; security: 101 tests, 99 passed, 2 skipped). The visual and
  real-window checks named above were not run here.

## 2026-11-19

### Commit round trip of edit mode on large documents (issue 423)

- Changed: SwRS-LIFE-039 renders at once after a block edit is committed, instead of after the
  adaptive pause of up to 1 s (normative change; a running render still finishes first), with a new
  row in its pause scenario. SwRS-TABLE-002 gets a verification note: the table handles are placed in
  the next frame, not while the page is patched. No other normative change.
- Tests: `test/node-services/build/buildQueue.test.ts`, `test/page/runtimeTableRowMove.test.ts`.

### Edit mode on large documents (issue 420)

- Changed: SwRS-LAYOUT-023 gets the row "An editor opens or closes on a top-level block that cannot break
  out: nothing is measured again" in its re-measure scenario; its known issue about the untested
  mutation observer is removed (now tested in a real browser). SwRS-PALETTE-021 and SwRS-TABLE-002 get a
  verification line each (no second caret measure on a key release; one table box read per handle
  placement pass). No normative change.
- Tests: `test/page/tableBreakout.test.ts`, `test/page/runtimeEditPalette.test.ts`,
  `test/page/runtimeTableRowMove.test.ts`.

## 2026-11-18

### Garden myst, code-blocks, gfm

- Mapping (old to new, the text and tests kept, the old id superseded): SwRS CODE-005 into CODE-001 and
  CODE-039 (line wrapping goes with numbering and emphasis); CODE-026 into CODE-019 (the copy request
  bounds); GFM-027 into GFM-021 (the checkbox toggle message); GFM-039 into GFM-040 and GFM-041; MYST-051
  into MYST-045 (the rename message and its answer); MYST-101 into MYST-096. Every old ID is replaced in
  the markers, the `depends_on` lists, the Main paths and the citation lines of CODE-001, CODE-008,
  CODE-014, CODE-039, MYST-038, MYST-045, BLOCK-041, TRUST-052 and TRUST-055; CODE-019 and GFM-021,
  which received the scenarios, drop their citation of the old ID.
- Added: StRS-GFM-005 (a writer picks one option of a radio choice list) with SwRS GFM-040 (a radio
  choice list renders as a radio group) and GFM-041 (choosing an option moves the (x)); SwRS MYST-102
  (dollar prices stay text and keep their emphasis), from StRS-MYST-006; StRS MYST-015 (admonitions and
  context tags), 016 (grids, cards, tabs), 017 (figures, tables) and 018 (definition lists, roles), which
  replace StRS-MYST-001 (Q2, superseded; its Main paths now point to the four).
- Reparented (`derives_from`): MYST-001, 006 and 013 to StRS-MYST-015; MYST-053, 098, 099 and 100 to
  StRS-MYST-016; MYST-031, 063 and GFM-031 to StRS-MYST-017; MYST-017 to StRS-MYST-018; MYST-097 to
  StRS-CORE-001 (Q3); MYST-019 keeps only StRS-MYST-009, and MYST-097 leaves StRS-MYST-005. The shared
  rules are cited by `depends_on` (garden-Q3): GFM-009 on CORE-003; MYST-031 on TRUST-025; MYST-036 and
  038 on MYST-097; CODE-017, CODE-019, GFM-021, MYST-045 and MYST-081 on the TRUST envelope and gate rules
  they use, and MYST-078, which no longer handles the banner message, drops TRUST-052 and TRUST-065;
  TRUST-005, TRUST-065 and CORE-012 no longer derive from StRS of these scopes.
- StRS text: GFM-002's rationale is corrected (the kept colours are named, hex, rgb/rgba and hsl/hsla)
  and re-approved by gaetan@xeberon.net on 2026-11-18 (Q1); CODE-001 says the code uses the Dark+ colours
  (Light+ when the dark code background is off) and that plain fences are numbered by the setting;
  GFM-003 loses its radio path (now StRS-GFM-005) and says each refusal returns the box; MYST-009 says a
  rename tells how many references still use the old name; MYST-005 is retitled "Constructs the preview
  cannot build stay visible and labelled" (Q5). A `### Use case diagram` (sequence, no SwRS IDs) is added to
  CODE-001, CODE-004, GFM-002, GFM-003, MYST-005, 006, 007, 009 and 012, and written with the new GFM-005
  and MYST-015 to 018; an added diagram needs no re-approval (garden-Q2).
- SwRS text: CODE-007 and CODE-039 retitled; the token-colour scenarios of CODE-001 and CODE-007 moved
  to CODE-040; MYST-100 is retitled to cover a card in a grid or alone and takes the card scenarios of
  MYST-053; MYST-078 drops its two banner scenarios, and MYST-081, which already opened the Problems
  view, takes the malformed or mismatched message; the dollar-price scenarios of MYST-024 moved to
  MYST-102; the cache and lazy-load scenarios of CODE-001 and MYST-024 became verification notes (Q4), as
  did the table source lines of GFM-008, the gallery scenarios of MYST-006 and the read-once target of
  MYST-057. Format drift fixed on the SwRS MYST-096 to MYST-100: the first H2 of MYST-096 and MYST-097 is
  the title, and the scenario tables of MYST-098, MYST-099 and MYST-100 are named scenario blocks.
- Placements: the alert-body click of GFM-009 lives in BLOCK-014, which already held it (Q6), and its
  markers moved there; the table palette action stays in MYST-063, since no PALETTE SwRS fits (Q7, to the
  owner). MYST-019's `{numref}` scenario ("shows its number, Figure 1") contradicts the code and
  renderReq.myst, which keep a numref as an inert placeholder: left as is and reported, no test added.
- Tests added: CODE-007 (one font scale, one box, the scroll rule), CODE-019 (a second click restarts),
  GFM-008 (a reference without a definition), GFM-021 (the host refusals), MYST-019 (a reference to a
  heading shows its text), MYST-024 (the KaTeX bundle missing, and the visual scenario
  myst/v47-maths-offline-light-900, which also checks MYST-102's dollar prices), MYST-053 (a ninth grid
  level stays a placeholder); StRS markers on scenarios for CODE-001, GFM-005, MYST-005, 006, 009 and 015
  to 018. The existing host test of an edit with no visible editor (documents.test.ts) is now marked
  GFM-021 and GFM-041.

### Garden the requirements of toolbar-navigation and lifecycle-sync (CR 346, round 4)

- Tested, verification notes updated: SwRS-TOOLBAR-001 (all 16 tooltips equal to their titles, the tooltip on
  keyboard focus, the 12 px and 14 px offsets and the text covered by the toolbar), 054 (the render gate of
  previewHistoryGo, and Back and Next follow only the current render), 090 (a malformed escape is blocked as
  undecodable), 094 (a relative link below the second root opens), 120 (the initial state, and a pairing of
  another document, revision or request is ignored), 030 (Scroll to the end), 006 (the browser find opens a
  folded section, driven by a text fragment; the duplicated "Verification notes" heading is removed). No
  normative change.
- Changed: the TOOLBAR-129 and 130 markers of `propertiesStyles.ts` each sit on its own part of the
  reduced-motion rule (the tooltip selectors, the rows rule); `PREVIEW_THEME_CSS` is byte-identical.
- Tests: `test/core/preview/toolbarReq.requirements.test.ts`, `test/page/toolbarReq.runtime.requirements.test.ts`,
  `test/session/toolbarReq.requirements.test.ts`, `test/session/previewNavigator.test.ts`,
  `test/core/navigation/previewNavigation.test.ts`, `test/visual/capture_toolbar_checks.py` (scenarios
  toolbar-navigation/v03 and v06 to v21).

## 2026-11-17

### Garden the requirements of toolbar-navigation and lifecycle-sync (CR 346, round 1)

- Merged (old superseded by new, scenarios, verification notes and `depends_on` folded into the new one):
  TOOLBAR-013 into LIFE-169; TOOLBAR-056 and 058 into 054; 065 into 059; 083 into 079; 113 into 077;
  122 and 126 into 120; 133 into 037; 022 into 018; 002 into 025; 005 into 003; 011 into 010; 132 into 009;
  014 and 131 into 012; LIFE-010 into LIFE-003; LIFE-055 into LIFE-049; LIFE-097 into LIFE-100 and LIFE-108
  (a defaults scenario in each); LIFE-171 into LIFE-001 (the Agents scenarios). Every old ID is replaced in
  the markers, the `depends_on` lists and the Main paths.
- Changed: SwRS-LIFE-004 is retitled and written in observable words; the internal scenarios of LIFE-069 and
  LIFE-156 moved to a verification line; LIFE-149 is no longer exempt; TOOLBAR-007 gets the scenario "The
  collapsed choice is kept for the workspace"; the scenario "Table handle strip at the top of the page" moved
  from TOOLBAR-001 to SwRS-TABLE-007 (a table-editing SwRS, which already specified the handle strip; the
  marker of tableMoves.ts moved with it). The draft StRS TOOLBAR-002 and 003 and the draft SwRS TOOLBAR-003,
  004, 006, 008, 009, 010 and 012 are now `proposed`.
- Reparented (`derives_from`): LIFE-100 and 108 to StRS-LIFE-010; LIFE-026 to LIFE-003 and TRUST-001; 032 to
  LIFE-003 and LIFE-005; 049 to LIFE-003, 005 and 007; 156 to LIFE-021; 069 and 071 to LIFE-005; 119 to
  LIFE-010; 125 to LIFE-010 and LIFE-014; 018 to LIFE-001; 002 to LIFE-007; 172 to BLOCK-001. The StRS-TOOLBAR
  references of SwRS-LIFE-169, LIFE-170 and TRUST-001 are dropped; StRS-TOOLBAR-001 depends on LIFE-169 and 170.
- Added: StRS-MDOKFSTUDIO-LIFE-022 "Closing a preview or a folder leaves nothing behind" (proposed), with two
  Main paths on SwRS-LIFE-143; its test marker is `test/integration/workspaceDisposal.test.ts`.
- StRS: TOOLBAR-001 and LIFE-014 are retitled and rewritten; TOOLBAR-011's clause now covers only links in the
  page (`allowOutsideWorkspaceLinks` is read on the frontmatter-link path only); stray `## User Need` headings
  removed; Main paths reshaped on TOOLBAR-001, 013, 014, LIFE-001, 005, 007, 010 and 021.
- Added: a `### Use case diagram` on each of the 17 in-force StRS of the two scopes (LIFE-001, 003, 005, 007,
  010, 014, 021, 022; TOOLBAR-001, 002, 003, 004, 006, 009, 011, 013, 014).
- Not done in this round (rounds 2 and 3): markers moved to the code that carries them, the CSS split, moved
  and new tests. Sources: the markers touched are in `src/` scrollCore.ts, scrollSync.ts and `test/`
  sourceMapping, runtimeScroll, pageSettings, trustReq, workspaceDisposal, tableMoves.

### Garden block-editing and table-editing

- Mapping (old to new, same text kept, the old id superseded): BLOCK-236..245 into BLOCK-259; TABLE-070, 073, 074, 076, 080 into TABLE-122; TABLE-003, 004, 005 into TABLE-055; BLOCK-029 into BLOCK-033; BLOCK-002 into BLOCK-014; BLOCK-129 into BLOCK-109; TABLE-102 into TABLE-094; BLOCK-258 into BLOCK-260 (parent BLOCK-003) and BLOCK-261 (parent BLOCK-008); TABLE-035 into TABLE-123..126; TABLE-118 into BLOCK-255. StRS-TABLE-011 is split into StRS-TABLE-013 (conversion) and StRS-TABLE-014 (minimal diff).
- Reparenting: each SwRS derives from the StRS of its behaviour. BLOCK-041, BLOCK-058 and BLOCK-109 are shared rules with one parent each (StRS-BLOCK-003, StRS-BLOCK-025, StRS-BLOCK-014); every other StRS that derived or cites them lists them in `depends_on` instead (Q3, see below).
- StRS text changes (non-approved only): TABLE-008, BLOCK-001 path 2, BLOCK-006 user_need and rewordings. A `### Use case diagram` is added to BLOCK-001, 006, 008, 011, 014, 016, TABLE-002, 006, 008, 013 and 014 (state or sequence Mermaid, no SwRS ids). `@tests_req StRS-...` markers are placed on real scenarios (BLOCK-016 Ctrl+C step, TABLE-002 moves, BLOCK-001 hover, click and reopen steps).
- Approved StRS corrected under the owner's advance agreement (garden-Q1), each re-approved by gaetan@xeberon.net on 2026-11-18: BLOCK-025 (the known-issue bullet removed, `depends_on` BLOCK-041, diagram), BLOCK-003 (the two pointers to other scopes dropped from the rationale, diagram), TABLE-001 (the rationale bullets that only pointed to another scope cut or trimmed, diagram), TABLE-012 (superseded). Their Main paths are unchanged.
- Split: StRS-TABLE-012 is superseded by StRS-TABLE-015 (cell formatting: SwRS TABLE-018, 085, 091) and StRS-TABLE-016 (insert and shape a table from the palette: SwRS TABLE-106, 111, 115, 117 and PALETTE-031). The StRS marker of `scenarioTableCellBold` moves to TABLE-015; the new real-input scenario `scenarioTableInsertFromSlash` (`test/integration/realInput/tableInsertSlash.ts`, RI-T45) validates TABLE-016.
- `depends_on` (garden-Q3, after CR 341): SwRS BLOCK-041 derives only from StRS-BLOCK-003, BLOCK-058 only from StRS-BLOCK-025, BLOCK-109 only from StRS-BLOCK-014. Added to `depends_on`: BLOCK-041 on StRS BLOCK-025, FMEDIT-001, GFM-003, MYST-009; BLOCK-058 on StRS BLOCK-006, BLOCK-014, FMEDIT-008, GFM-003, REVIEW-015; BLOCK-109 on StRS FMEDIT-008 (BLOCK-006, 014, 016, FMEDIT-008 and REVIEW-008 already had BLOCK-041).
- Owner question (edit mode at reopen): the StRS-BLOCK-001 text (description, user_need, Path 2 "edit mode last chosen", "remembered per workspace") says a reopened preview starts in the edit mode last chosen, while SwRS LIFE-170/172 and the code (since b84b0585) start every fresh panel in preview mode. The StRS text is left as is pending the owner's decision; only its diagram and the RI-T16 reopen step follow the code.
- BLOCK-261: the code ignores Tab in that situation, while the spec said it leaves on Tab. The SwRS states what the code does; the owner decides.
- Tests: new tests for BLOCK-259 (malformed messages), BLOCK-058 (cancelled session that autosaved), TABLE-018 (pointer press 500 ms, `test/page/runtimeTableCellBlur.test.ts`), TABLE-122 and TABLE-094 (`test/page/modules/listTable.test.ts`). TABLE-055 marker on all six structural `addAction` calls in `src/page/features/tableCellEditor.ts`. BLOCK-102 Verification notes name no Enter tests (BLOCK-253 covers Enter).

### Gardening of review-annotations, frontmatter-editing, frontmatter-schema

- Merged (the survivor keeps its ID and takes the scenarios, verification notes and `depends_on` of the absorbed
  SwRS; the absorbed one is `superseded`): REVIEW-069 into REVIEW-054; REVIEW-070 and REVIEW-071 into REVIEW-074;
  REVIEW-081 folded into REVIEW-044 (now "a comment editor sends its text on Save or Cmd+Enter and keeps it until the
  host accepts it", with a comment-box and a reply-box scenario table); REVIEW-101 into REVIEW-100; REVIEW-216 into
  REVIEW-017; REVIEW-156 into REVIEW-152; REVIEW-178 into REVIEW-186 and REVIEW-192; REVIEW-007 into REVIEW-006
  and REVIEW-009; REVIEW-005 and REVIEW-010 into REVIEW-009; REVIEW-200 and REVIEW-203 into REVIEW-195; REVIEW-208
  into REVIEW-207; FMEDIT-054 into FMEDIT-016 (it did not take FMEDIT-054's parent TRUST-009); FMSCHEMA-060 into
  FMSCHEMA-050. Markers naming an absorbed ID were renamed to the survivor; no marker in `src/` or `test/` names a
  superseded or deprecated SwRS of these scopes.
- Text fixes without a merge: REVIEW-086 (Delete with its confirmation), REVIEW-094 and REVIEW-119 (the scenarios
  "Typing writes nothing" and "Change of a clean document" and the `shiftForEdits` marker move to REVIEW-094),
  REVIEW-133 and REVIEW-167 (a comment and a thread in a tab item keep their own source lines).
- Superseded: StRS-MDOKFSTUDIO-FMSCHEMA-002 by StRS-MDOKFSTUDIO-FMSCHEMA-001; SwRS FMSCHEMA-017, 018 and 076 now
  derive from StRS FMSCHEMA-001.
- Added: StRS-MDOKFSTUDIO-REVIEW-018 (a writer compares each changed block with its last-commit version side by
  side); SwRS REVIEW-006, 008 and 009 derive from it, no longer from REVIEW-008 and REVIEW-017 only. Use case diagrams
  added to StRS FMEDIT-001, 005, 008, FMSCHEMA-001, 006, 010, 014, REVIEW-008, 017 and 018.
- Reparenting: shared rules are cited by `depends_on` instead of derived. Removed from `derives_from`: FMEDIT-001,
  FMEDIT-008 and REVIEW-008 from BLOCK-041; FMEDIT-001, FMEDIT-008 and REVIEW-015 from BLOCK-058; FMEDIT-008 from
  BLOCK-109 and TRUST-005; FMEDIT-008 and REVIEW-015 from TRUST-065; REVIEW-001 from TRUST-001; REVIEW-012 from
  LIFE-170; FMEDIT-005 from FMSCHEMA-084 (now `relates_to`); FMSCHEMA-091 gains `relates_to` StRS FMSCHEMA-001.
- Owner approval: the approved StRS REVIEW-001, 003, 012 and 015 were re-approved by the owner on 2026-11-17
  (`approved_at` 2026-11-17T22:55:00+01:00). Commits: "docs: add a use case diagram to the comments file StRS",
  "docs: add a use case diagram to the comment write StRS and cite the merged reply SwRS", "docs: state that the TODO
  action comes from the palette or the slash menu", "docs: add a use case diagram to the thread reply StRS, undo step
  cited not derived". REVIEW-012 now says the TODO action comes from the palette or the slash menu (it has no
  shortcut).
- Markers: the 14-ID file-level blocks of `okfFrontmatter.test.ts` and `previewEditing.test.ts` are split onto their
  tests and steps (at most 3 per marker block); `realInput/markers.ts` lost the FMEDIT-019, FMSCHEMA-039, 043, 063
  lines and the StRS FMEDIT-001, 005, 008, FMSCHEMA-001, 014 lines, which now sit on their scenarios; the
  FMEDIT-054 check moved onto a focused FMEDIT-016 test in `pageToHost.test.ts`; `propertiesTable.ts`,
  `okfFrontmatter.ts`, `frontmatterEdit.ts` and `commentStyles.ts` carry one marker per branch (the comment
  stylesheet is split into named parts, same bytes); `scripts/marker-baseline.json` only shrank.
- New tests: `okfFrontmatter.test.ts` and `previewEditing.test.ts` keep their assertions (the patch tests moved to
  `okfFrontmatterPatches.test.ts`, the step helpers to `previewEditingHelpers.ts`, for the 1500-line limit); a flush
  test (FMEDIT-067) in `frontmatterEdit.test.ts`; a comments-file rename test (REVIEW-125) in
  `reviewReqComments.requirements.test.ts`; a refusal test of the frontmatter save message (FMEDIT-016) in
  `pageToHost.test.ts`; `commentStyles.test.ts` is marked; two real-window steps in `previewEditing.test.ts`
  (schema order and badge, schema problem row) and the real-window scenario `scenarioTodoToggle`
  (`realInput/blockKeys.ts`, REVIEW-012), type-checked only. Each new unit test was shown failing once with a
  broken assertion.
- No product behaviour change.
- Verified: `just requirements-update` and `just requirements-lint` pass (0 files would change after the update);
  `okfreq trace requirements --json` shows each in-force SwRS of the three scopes with an `@implements_req` and a
  focused `@tests_req`, and a validation test on each in-force StRS; `just check` and
  `just check-settings unit` pass; the real-window suites (`just e2e`) were not run.

### Garden the requirements of palette-slash, theme-zoom and layout-width (CR-345)

- Added (proposed): StRS-MDOKFSTUDIO-PALETTE-019, 020 and 021 replace the umbrella StRS-MDOKFSTUDIO-PALETTE-001
  (formatting buttons and shortcuts; GitHub Flavored Markdown constructs; MyST constructs), and SwRS-MDOKFSTUDIO-PALETTE-276
  to 280.
- Superseded, old to new:
  - StRS-PALETTE-001 to StRS-PALETTE-019, 020, 021;
  - SwRS-PALETTE-045, 048, 135, 138, 126 to PALETTE-276 (inline marker buttons);
  - SwRS-PALETTE-049, 052, 053, 123, 267 to PALETTE-277 (line-prefix buttons);
  - SwRS-PALETTE-265, 273, 274 to PALETTE-278 (starter blocks) and PALETTE-001 (mode membership);
  - SwRS-PALETTE-130, 137 to PALETTE-127; SwRS-PALETTE-268 to PALETTE-238;
  - SwRS-PALETTE-010 and SwRS-THEME-013 to SwRS-LIFE-169; SwRS-LAYOUT-018 to SwRS-LAYOUT-011.
- Split out: the scroll-follow scenario of PALETTE-021 became PALETTE-279 (derived from StRS-PALETTE-005), the rule
  icon of PALETTE-002 became PALETTE-280 (derived from StRS-PALETTE-019).
- Reparented: the in-force SwRS that derived from StRS-PALETTE-001 now derive from 019, 020 or 021 (PALETTE-039 and
  052 keep StRS-PALETTE-015 too), or only from the other parent they already had (StRS-PALETTE-002, 005, 007, 013,
  015 or 018); PALETTE-114 derives from StRS-REVIEW-015, PALETTE-275 from StRS-PALETTE-015, and PALETTE-115 from
  StRS-PALETTE-020 only (it no longer derives from StRS-PALETTE-005); the deprecated PALETTE-086 keeps
  StRS-PALETTE-001. Other SwRS only drop a palette or theme parent and keep their other parents: TABLE-085 drops
  StRS-PALETTE-015, TABLE-111 drops StRS-PALETTE-001, CORE-028 drops StRS-THEME-002, TRUST-001 drops
  StRS-PALETTE-002, TRUST-005 and TRUST-065 drop StRS-PALETTE-007 and 013, TRUST-006 drops StRS-THEME-011, and
  PALETTE-192, 196 and 203 drop StRS-PALETTE-013. SwRS-LIFE-169 and LIFE-170 no longer derive from StRS LAYOUT-003,
  PALETTE-002, THEME-004 and THEME-011, which cite them through `depends_on`. Main paths that cited a superseded SwRS
  now cite the merged one.
- Changed text: StRS PALETTE-002 (four nested modes), PALETTE-005 (title reworded, "visible" becomes "in reach"),
  PALETTE-018 (Explorer drops, pasted URL), LAYOUT-004 (history removed) and THEME-002 (the clause on recording the
  reduced-motion preference removed); a `### Use case diagram` added on all 15 in-force StRS of the three scopes.
- Rewritten in place (same ID, text corrected): SwRS-THEME-034, PALETTE-275, LAYOUT-023, LAYOUT-044, THEME-001,
  LAYOUT-022, LAYOUT-011, LAYOUT-001, LAYOUT-002 (verification notes), THEME-016 and THEME-043 (verification
  notes); the SwRS that took merged text: PALETTE-001, 127 and 238, LIFE-169 and LAYOUT-011; PALETTE-002 and 021 lost
  the text split out to PALETTE-280 and 279. The table scenarios of LAYOUT-023 moved to LAYOUT-044; the Margin
  wide-table scenario of LAYOUT-022 and the narrow-table part of a LAYOUT-001 scenario now point to LAYOUT-032; the
  machine geometry checks scenario of LAYOUT-001 was removed (test infrastructure, not a requirement) and the
  unknown-mode refusal of THEME-001 was removed (LIFE-170 owns it). Verification notes and known issues of
  LAYOUT-002, 011, 022, 023, THEME-016 and THEME-043 name the new unit tests.
- Edited in place, no wording change (the `implemented_in_files` and `tested_in_files` lists follow the moved
  markers): SwRS-LAYOUT-032, 043, LIFE-049, PALETTE-069, 078, 148, 232 and THEME-025, 031.
- New unit tests: `test/core/preview/layoutThemeStyles.test.ts`, `test/page/widthModeScenarios.test.ts`, and cases in
  `previewConfiguration`, `firstClearance` and `runtimePageControls` tests.
- Approved StRS: the owner agreed in advance (CR-345 `02-answers.md`, garden-Q1) to the text corrections of
  StRS-LAYOUT-001 and StRS-LAYOUT-003; StRS-PALETTE-015 only gets a diagram and generated links, which need no
  re-approval (garden-Q2). The `approved_at` and `verified.at` of the three are set to 2026-11-17 (`approved_by`
  unchanged) and the Driver records the re-approval.
- Checks run: `just requirements-update`, `just requirements-lint`, `just check-markers` and
  `okfreq validate --check-links`.

### Gardening of rendering-core, diagrams and trust-security (CR-347)

- Added (proposed): StRS-MDOKFSTUDIO-DIAG-015 (charts and drawings), CORE-006 (writing skill), CORE-007 (release) and
  CORE-008 (published site); SwRS-MDOKFSTUDIO-CORE-088 (CommonMark, palette-mode and long-document scenarios split from
  CORE-001), CORE-089 (inline code split from CORE-028), DIAG-129 (the renderer-script rule, written once), TRUST-091
  (restricted-reads images split from TRUST-002) and TRUST-092 (the package bundle split from TRUST-074).
- Superseded, old to new:
  - SwRS-TRUST-006 to TRUST-005 (the 13 `depends_on` links and CODE-025 now point to TRUST-005);
  - SwRS-GFM-029 to CORE-071, and GFM-030, GFM-033, CORE-044 and CORE-062, which pointed to GFM-029, to CORE-071;
  - SwRS-TRUST-061, 062, 063 and 064 to TRUST-059 (payload table added; TRUST-059 also derives StRS TOOLBAR-011 and
    BLOCK-006).
- Merged, not superseded: the "drawn once" rule of the diagram engines now sits in DIAG-009 (engine-agnostic);
  DIAG-039 and DIAG-123 keep their own behaviour and cite DIAG-009, and DIAG-097 lost its cache text. DIAG-039 and DIAG-123 were not
  superseded as first planned, because they hold other behaviour (PlantUML key and queue; the chart picture).
- Split: CORE-001 (to CORE-088), CORE-028 (to CORE-089), DIAG-001 (renderer-script rule to DIAG-129, cited by DIAG-001,
  DIAG-023 and DIAG-124 through `depends_on`), TRUST-002 (to TRUST-091), TRUST-074 (icon stays; bundle to TRUST-092).
- Reparented: DIAG-121 to 127 now derive from StRS DIAG-015; CORE-073 and 074 from CORE-006; CORE-075, 076 and 078 from
  CORE-007; CORE-069 and 080 to 086 from CORE-008. Dropped as parents: TRUST-052 (CORE-001), REVIEW-017 and 038
  (DIAG-001, DIAG-006), DIAG-001 SwRS (DIAG-006), TRUST-074/075 (DIAG-006), TRUST-065 and 090 (DIAG-009), LIFE-026
  (TRUST-001), CORE-041 (TRUST-006), LIFE-062 (TRUST-004), BLOCK-238, FMEDIT-054 and GFM-027 (TRUST-009). StRS DIAG-006
  and DIAG-015 list DIAG-009 and DIAG-129 under `depends_on`; the refusal rows of CORE-013, DIAG-054 and DIAG-122
  cite the allowed-roots rule TRUST-025.
- Decisions: DIAG-061 keeps its own include depth rule (`MAX_INCLUDE_DEPTH`, `PLANTUML_INCLUDE_MAX_DEPTH`) instead of
  citing CORE-013. TRUST-086 (only parent StRS TRUST-009) and DIAG-050 (only parent StRS DIAG-009) keep their single
  parent, so the planned drop did not apply. StRS CORE-002 is reworded to what the code does: included content is
  shown in place and edited in its own file (the old text promised editing from the include location, which the code
  never allowed); the owner is asked in the pull request.
- Changed text: StRS DIAG-007 (at most 2 processes at once), DIAG-009, TRUST-009, TRUST-012, TRUST-014; CORE-070
  rewritten as an observable outcome; W002 cleared on CORE-071, 076, 078, 080 and 085 (placeholders written without
  angle brackets); a `### Use case diagram` on the 17 in-force StRS of the scope (CORE-003 is a state diagram, kept
  simple and not checked in Node).
- Approved StRS: the owner agreed in advance (garden-Q1) to the corrections of StRS CORE-001 (refusal option removed
  from Main path 1), DIAG-001 and DIAG-006 (rationale trimmed to the need, constraints and Main paths); their
  `approved_by` and `approved_at` are set again (2026-11-17, +01:00) and the Driver records the re-approval, one commit
  per StRS.
- Not in this change yet: the marker moves (spec section 5) and the new tests (sections 6 and 7).

### Use case diagram on each StRS page

- Added: SwRS-MDOKFSTUDIO-CORE-087 (proposed, derived from StRS-MDOKFSTUDIO-TRUST-014): the site requirements
  viewer draws the Mermaid fence of a `### Use case diagram` section as an inline SVG in the site's colours under
  the user need, and the site build stops with the StRS id and Mermaid's message when a fence cannot be drawn.
  `project.guidelines.md` gets the rule "Use case diagram of a StRS" (optional, before Main paths).
- Sources: `test/site/requirementsViewer/useCaseDiagram.ts`, `write.ts`, `pages.ts`; marker in
  `src/core/render/requirementsViewer.markers.ts`. Tests: `test/site/requirementsViewer/useCaseDiagram.test.ts`,
  `pages.test.ts`, `model.test.ts`.

### Requirement markers gated

- Changed: SwRS-MDOKFSTUDIO-DIAG-128 gets its implementation markers (`whenDiagramsSettled` and the export
  run in `src/page/modules/exportSnapshot.ts`, `embedImages` in `src/core/export/exportContent.ts`); the stale
  `@tests_req SwRS-MDOKFSTUDIO-LAYOUT-021` is removed from `test/session/diagReq.viewState.requirements.test.ts`;
  `just check-markers` now refuses an in-force SwRS with no `@implements_req`, a marker block of more than 3 IDs
  and a companion marker line that does not name its scenario or code point (baseline
  `scripts/marker-baseline.json`); the four `*.markers.ts` companions name their code points and
  `plantumlBundle.markers.ts` now marks `esbuild.mjs`. No normative change.
- Sources: `scripts/check-marker-companions.mjs`, `src/page/modules/exportSnapshot.ts`,
  `src/core/export/exportContent.ts`. Tests: `test/build/checkMarkers.test.ts`.

### A Main path may cite an SwRS the StRS depends on (CR 341)

- Changed: `requirements/guidelines/project.guidelines.md` ("Main paths of a StRS"): a cited SwRS derives from the StRS or is in its `depends_on`. No requirement changed.
- Sources: `scripts/check_main_paths.py`. Tests: `test/build/test_check_main_paths.py`.

## 2026-11-14

### The version commit carries no Signed-off-by trailer (CR 325)

- Changed: SwRS-MDOKFSTUDIO-CORE-075 (the version script creates one commit `chore: version X.Y.Z` with
  no `Signed-off-by` trailer; description, normative text and nominal scenario).
- Sources: `scripts/version.py`. Tests: `test/build/test_release.py`.

### The version push dispatches the release workflow (CR 324)

- Changed: SwRS-MDOKFSTUDIO-CORE-076 (nominal scenario "Version change on main with a green heavy run":
  `release` dispatches the Release VSIX workflow with the tag instead of calling it; no other change).
- Sources: `.github/workflows/ci.yml`, `.github/workflows/release.yml`. Tests: `test/build/test_workflows.py`.

## 2026-11-13

### A grid behind a tab list marker opens the editor on its own line (CR 321)

- Changed: SwRS-MDOKFSTUDIO-BLOCK-258 (boundary scenario "A grid card inside a list item" now covers a
  marker followed by a tab and cards indented with a tab; verification note extended; no normative change).
- Sources: `src/core/render/mystGridToctree.ts`. Tests: `test/core/render/gridCardTitleSourceLine.test.ts`.

### A grid card in a list item opens the editor on its own line (CR 319)

- Changed: SwRS-MDOKFSTUDIO-BLOCK-258 (new boundary scenario "A grid card inside a list item" and its
  verification note; no normative change).
- Sources: `src/core/render/mystGridToctree.ts`. Tests: `test/core/render/gridCardTitleSourceLine.test.ts`.

### A grid inside a GitHub alert stays inside it (CR 320)

- Changed: SwRS-MDOKFSTUDIO-GFM-009 (new row in "Alerts inside a colon container": the admonition's colon
  fence is longer than every colon fence of its body, so a `::::{grid}` of cards stays in the note and the
  text after the alert stays outside; criteria and method extended).
- Sources: `src/core/render/mystGithubAlerts.ts`. Tests: `test/core/render/alertInsideColonContainer.test.ts`.

### The floating toolbar becomes a 4 x 4 grid (CR 318)

- Changed: SwRS-MDOKFSTUDIO-TOOLBAR-001 (four rows of four buttons: main, navigation, view, review; the
  Tab order; the handle strip geometry y 12 to 146, confirmed by the heavy run log: toolbar 134x134 at 12),
  SwRS-MDOKFSTUDIO-TOOLBAR-005 (Fold on row 3), -007 (the collapsed Tab order is Refresh, Edit, Export to
  HTML and Show view controls, fixing a wrong scenario; the group holds three rows), -130 (rows 2 to 4),
  SwRS-MDOKFSTUDIO-TRUST-001, SwRS-MDOKFSTUDIO-LIFE-049 (pending notice 160 px from the top when
  expanded), -170, SwRS-MDOKFSTUDIO-REVIEW-008 (Side-by-side on row 4), SwRS-MDOKFSTUDIO-THEME-001 (Theme
  on row 2), the known issue of SwRS-MDOKFSTUDIO-LAYOUT-020 and StRS-MDOKFSTUDIO-TOOLBAR-001.
- Approved: StRS-MDOKFSTUDIO-LAYOUT-003 changed with the owner's agreement of 2026-11-13 (the Width button
  is on row 3; `approved_by` gaetan@xeberon.net, new `approved_at`).
- Sources: `src/core/preview/previewToolbar.ts`, `src/core/preview/styles/pageChromeStyles.ts`. Tests:
  `test/core/preview/previewStyles.test.ts`, `test/visual/capture_layout_checks.py`,
  `test/integration/tableMoves.ts`, `test/page/runtimePageControls.test.ts`.

### Cmd+S saves the document from the preview (CR 312)

- New, proposed, deriving from StRS-MDOKFSTUDIO-BLOCK-008: SwRS-MDOKFSTUDIO-LIFE-173 (the save key with
  the focus in the side preview writes the text typed in an open block or cell editor, keeps that editor
  open, writes and closes an open frontmatter field, then saves the document the preview shows). Its
  sources are `src/host-vscode/activation.ts`, `src/session/previewManager.ts`,
  `src/session/features/blockEdits.ts`, the two protocol messages and `src/page/features/blockEditor.ts`;
  its tests are `test/session/saveCommand.test.ts`, the page runtime tests, the protocol tests,
  `test/security/package-contract.test.ts` and `test/integration/saveKey.test.ts`.
- The custom editor is not claimed: its native save is checked in the real-window test (decision 5).

## 2026-11-12

### The e2e report names each failed visual check (CR 306)

- SwRS-MDOKFSTUDIO-CORE-076 gains a boundary row on the failure text of the `report` stage: each
  `{page, detail}` failure of a visual manifest prints as `<page>: <detail>`, never as
  `[object Object]`. Its code is `scripts/e2e-campaign.mjs` (`failureText`) and its test is
  `test/site/e2eCampaign.test.ts`.

### A grid inside a quote maps its cards to their own lines (CR 308)

- SwRS-MDOKFSTUDIO-BLOCK-258 (proposed, not approved): new boundary scenario "A grid card inside a
  quote" (a `{grid}` written in a `>` quote whose body starts with a blank quoted line opens the
  editor on the card's own line, not the line above); no normative change. Tests in
  `test/core/render/gridCardTitleSourceLine.test.ts`.

### A GitHub alert keeps its title when it starts with a heading or a bold line

- SwRS-MDOKFSTUDIO-GFM-009 (proposed, not approved): new boundary scenario "The first body line never
  becomes the title" (`> [!NOTE]` followed by a heading or a lone bold line keeps the title Note and
  the line in the body, as GitHub renders it); `src/core/directives/admonition.ts` is added to its
  sources and `test/core/render/alertTitle.test.ts` to its tests.
- SwRS-MDOKFSTUDIO-MYST-001 (proposed, not approved): a boundary line says that a GitHub alert is not
  an untitled admonition, so the title shortcut does not apply to it.

### Export to HTML keeps what is under an open editor (CR 310)

- SwRS-MDOKFSTUDIO-TOOLBAR-137 amended: the Known issue row ("A block editor is open") is replaced by
  the behaviour: a block, a table cell or a front matter key or value being edited is written as last
  rendered, the editor stays open and the export saves nothing. The Known issue was wrong for a block:
  it was already exported. The reproduction (`test/page/exportWhileEditing.test.ts`) showed the real
  losses were the table cell (its content stayed in a hidden wrapper) and the front matter key and
  value (their display kept `hidden`); `removeChrome` now unwraps and shows them. Verification adds
  that test and the visual scenario toolbar-navigation/v44.

### A long heading in the sticky band stays on one line (CR 311)

- SwRS-MDOKFSTUDIO-TOOLBAR-025 amended: each heading level of the band stays on one line, cut with an
  ellipsis, instead of wrapping onto more lines; the scenario "Long heading path wraps" is replaced
  by "Long heading cut with an ellipsis"; visual scenario v05 is reworded (new slug
  `v05-sticky-long-path-ellipsis-dark-460`) and a new visual scenario
  `toolbar-navigation/v45-sticky-long-title-zoom-160-cream-900` is added.
- StRS-MDOKFSTUDIO-TOOLBAR-004: the rationale line says the band keeps each level on one line, cut with
  an ellipsis, instead of wrapping in a narrow pane.

### One cream look for the whole published site (CR 303)

- New, proposed, deriving from StRS-MDOKFSTUDIO-TRUST-014: SwRS-MDOKFSTUDIO-CORE-086 (every page and
  social picture of the Pages site uses the cream palette of the extension, every page carries the one
  site header, and no page has a dark palette, a `prefers-color-scheme: dark` rule or a theme switch).
  Its source companion is `src/core/render/siteTheme.markers.ts`; its tests are in
  `test/site/siteTheme.test.ts`, `test/site/siteLinks.test.ts` and `test/site/requirementsViewer/`.
- SwRS-MDOKFSTUDIO-CORE-069 (proposed, not approved): its verification note no longer says that the
  published look in light and dark is not asserted; the look is cream only and CORE-086 asserts it.

### The site requirements viewer replaces the Requirements page (CR 302)

- SwRS-MDOKFSTUDIO-CORE-069 (proposed, stable, not approved) amended: the Requirements home is now
  written at `requirements/` and keeps the chain diagram, the worked example and the figures; the
  old `requirements.html` redirects to it, the site navigation links `requirements/`, and the
  lifecycle is read from `req_lifecycle` (falling back to `lifecycle`). Its source companion is now
  `src/core/render/requirementsViewer.markers.ts`, its tests are in `test/site/requirementsViewer/`.
- New, all proposed, all deriving from StRS-MDOKFSTUDIO-TRUST-014: CORE-080 (areas, area pages and use
  case lists), CORE-081 (the map of a use case from its Main paths), CORE-082 (a page for each
  behaviour), CORE-083 (retired requirements behind History), CORE-084 (the search index), CORE-085
  (a social card for each level).
- The `### Main paths` format is unchanged (documented in `project.guidelines.md`, checked by
  `scripts/check_main_paths.py`); the viewer reads it with its own parser, which does not check the
  cited ids.

### Main paths in the StRS

- 78 of the 80 active StRS got a `### Main paths` section (one or two paths each), drawn from the StRS
  and the active SwRS that derive from it. Each step and option cites an existing, active SwRS of that
  StRS and says only what that SwRS specifies. No SwRS, scenario or criterion was changed.
- StRS left without a section, because their SwRS are unrelated constraints and not a path:
  StRS-MDOKFSTUDIO-TRUST-012 (SwRS TRUST-070 and TRUST-074: no mention of Sphinx, an icon) and
  StRS-MDOKFSTUDIO-TRUST-014 (SwRS CORE-069, TRUST-074 and TRUST-075: requirements page, icon, Node and
  registry pins).
- The 16 approved StRS changed, with the owner's agreement of 2026-11-12 ("Yes, all 16"), were restamped:
  `approved_at` (2026-11-12T12:30:00+01:00, `approved_by` stays gaetan@xeberon.net): BLOCK-003, BLOCK-025,
  CORE-001, DIAG-001, DIAG-006, GFM-002, LAYOUT-001, LAYOUT-003, MYST-001, PALETTE-015, REVIEW-001,
  REVIEW-003, REVIEW-012, REVIEW-015, TABLE-001, TABLE-012.
- New check `scripts/check_main_paths.py`, run by `just requirements-lint`: every SwRS cited in a Main
  paths section must exist, be active (draft, proposed or approved) and derive from that StRS. The
  format is documented in `requirements/guidelines/project.guidelines.md`. The check is build tooling and
  has no SwRS.
- Verified: `just requirements-update` (no further change), `just requirements-lint` (main paths: 78 StRS
  checked, 536 SwRS citations, all valid), `just release-tests`.

## 2026-11-11

### The label rename field no longer covers the table below its icon (CR 290, QA271-09)

- SwRS-MDOKFSTUDIO-MYST-038 (proposed, stable, not approved) amended: the Rename label field of a label
  held by no paragraph or heading (a table, a code block, a figure, a directive) opens above its icon,
  anchored by its bottom edge, after scrolling the page up by the missing height when the room above is
  short; at the very top of the document it opens under the icon as before. A press on a table cell
  while the field is open closes it and opens the cell editor in the same click (the outside-press
  row, now tested). The field's padding and border no longer push it past a narrow pane. No approved
  requirement changed. Source: place in src/page/modules/labelRename.ts (and box-sizing in
  src/core/preview/styles/contentBlockStyles.ts); tests: test/page/modules/labelRename.test.ts,
  test/integration/realInput/labelRenameAboveTable.ts and test/visual/capture_label_rename.py.

### Find scrolls a sideways-scrolled table to its hit (CR 289, QA271-08)

- SwRS-MDOKFSTUDIO-TOOLBAR-010 (draft, not approved) amended: the current match is also brought into view
  inside any box that scrolls sideways (a wide table or its wrapper, a code block), innermost first, so the
  hit text lies inside the box with a 16 px margin (a hit wider than the box is aligned on its start; a hit
  already in view writes no scrollLeft; the page never scrolls sideways). New nominal scenario and two
  boundary rows. No approved requirement changed. Source: src/page/modules/revealInline.ts (called by
  scrollToCurrent in src/page/modules/findBar.ts); tests: test/page/modules/findBar.test.ts,
  test/visual/capture_find_wide_table.py (toolbar-navigation/v41) and
  test/integration/realInput/findWideTable.ts.

### A "Tab: new row" hint in the last cell, and Escape removes an empty row added by Tab (CR 293, QA271-13)

- SwRS-MDOKFSTUDIO-TABLE-035 (proposed, stable, not approved) amended: in the last cell of the last
  rendered row of a table the cell editor shows the hint Tab: new row in its actions row before Done
  and Cancel, and the text box names it with `aria-describedby`; no other cell shows it; the editor
  reopened in the row that Tab added remembers it (see TABLE-025). New scenario "The last cell shows the
  Tab hint". SwRS-MDOKFSTUDIO-TABLE-025 (proposed, stable, not approved) amended: Escape or Cancel in a
  row that Tab added in the session that opened in it, every cell of the row being empty once the open
  cell is back to its opening text, removes the row and saves the table in one edit; the mark lives for
  that session only and a row added with Row below is never marked. Five scenarios added (Escape, Cancel,
  typing in the first cell, a cell left holding text, Row below). No approved requirement changed.
  Source: src/page/modules/tableTabRow.ts, cancelTableCellEdit, tabThroughTableCells and
  renderTableCellEditor in src/page/features/tableCellEditor.ts, the `addedRow` flag of
  PendingBlockNavigation (src/page/features/pageRuntime.ts, blockEditor.ts) and
  resumePendingBlockNavigation in src/page/features/editMode.ts; tests:
  test/page/runtimeTableCellTabRow.test.ts, test/visual/capture_table_tab_hint.py (v30, v31) and
  test/integration/realInput/tableTabRow.ts (real window, CI only).

### A spreadsheet paste into a table cell fills the cells (CR 292, QA271-12)

- New SwRS-MDOKFSTUDIO-TABLE-120 (proposed, stable, not approved): a text with a tab pasted into a cell
  text box is a grid paste. Its values fill the cells from the open cell, rightwards and downwards, the
  missing columns are added at the right and the missing rows at the end, the table is saved in one edit
  (one undo step) and the editor reopens in the start cell. SwRS-MDOKFSTUDIO-TABLE-091 (proposed, stable,
  not approved) amended: its pasted line break scenario is a text without a tab, and it relates to
  TABLE-120. No approved requirement changed. Source: src/page/modules/tableGridPaste.ts and the paste
  listener of src/page/features/tableCellEditor.ts; tests: test/page/modules/tableGridPaste.test.ts,
  test/page/runtimeTableCellPaste.test.ts, test/integration/realInput/tableGridPaste.ts and the visual
  scenario table-editing/v32-grid-paste-light-900 (test/visual/capture_table_grid_paste.py).

### A table inside a quote, an alert or an admonition opens the cell editor (CR 291, QA271 C3-3)

- SwRS-MDOKFSTUDIO-TABLE-121 added (proposed, stable, not approved), deriving from StRS-MDOKFSTUDIO-TABLE-001:
  a click on a cell of a pipe table inside a blockquote, a GFM alert or a MyST admonition opens the cell
  editor and the table bar; every table line is written back with its container prefix, the other lines of
  the container stay byte for byte, a table that cannot be located safely opens the raw block editor, and
  Convert to list-table is disabled for it. The row and column handles move such a table with the prefix
  kept. Non-normative boundary rows added to TABLE-002 and TABLE-007 (the row and column handles of a
  contained table), TABLE-035 (the reopen after Tab finds the table by its rank) and TABLE-070 (Convert
  to list-table disabled with its reason). TABLE-001 gains a related-requirements line. No approved requirement changed. Source:
  src/page/modules/tableInContainer.ts, markdownTable.ts (serialize), features/blockSourceEditor.ts,
  blockEditor.ts, editMode.ts, tableCellEditor.ts, tableRowMove.ts; tests:
  test/page/modules/tableInContainer.test.ts, test/page/runtimeTableInContainer.test.ts,
  test/page/runtimeTableRowMove.test.ts, visual scenarios table-editing/v33 and v34 and
  test/integration/realInput/tableInContainer.ts.

### Export a page to one self-contained HTML file (CR 288)

- StRS-MDOKFSTUDIO-TOOLBAR-014 and SwRS-MDOKFSTUDIO-TOOLBAR-134, -135, -136, -137, SwRS-MDOKFSTUDIO-FMSCHEMA-091
  and SwRS-MDOKFSTUDIO-DIAG-128 added (proposed, not approved): the Export to HTML command and toolbar
  button, the removal of links to other files after a warning, the self-contained file without script,
  the content without comments and editing controls, the closed properties details and the exported
  diagrams. SwRS-MDOKFSTUDIO-TOOLBAR-001 (proposed, stable, not approved) amended on the owner's decision:
  the toolbar holds 16 buttons, the main row has four (Refresh, Edit, Export to HTML, collapse) and the
  other four rows keep three; the toolbar stays no wider than 134 px. SwRS-MDOKFSTUDIO-TRUST-001 counts
  16 buttons. No approved requirement changed. Source: src/core/export/, src/page/modules/exportSnapshot.ts,
  src/session/features/htmlExport.ts, src/core/preview/previewToolbar.ts and src/host-vscode/activation.ts;
  tests: test/core/export/htmlExport.test.ts, test/page/modules/exportSnapshot.test.ts,
  test/session/htmlExport.test.ts, test/core/preview/previewStyles.test.ts,
  test/visual/capture_export_html.py and test/integration/exportHtml.test.ts.
- CI fix at 460 px: SwRS-MDOKFSTUDIO-MYST-081 (proposed, not approved) now reserves 156 px at the right of the
  warning banner (the four-button toolbar row) instead of 124 px; StRS-MDOKFSTUDIO-TOOLBAR-001 lists Export to
  HTML in row 1. The inline-code control paragraph of test/visual/fixtures/22-inline-code.md is shorter so it
  stays on one line beside the wider floating toolbar; the check itself is unchanged.
- Round 2: TOOLBAR-134 states the too-large and refused snapshot (the page and the host answer, the
  button works again); TOOLBAR-137 states that an unavailable diagram does not hold the export and
  records the open block editor as a known issue (the block is missing from the file; backlog item).

## 2026-11-10

### Block ids and tokens at the end of a table row (CR 279, QA271-02 and QA271-10)

- SwRS-MDOKFSTUDIO-TABLE-001, -002, -007, -076, -094, -102, -111, -117 and -070 (proposed, stable, not approved)
  amended: a body row with text after the closing pipe of its last column (`| a | 1 | ^row-a`) is a row
  of the header's columns plus a tail kept verbatim, so the table stays editable (cell editor, row and
  column handles); a column move or insert that makes the source's last column no longer last lifts a
  `^id` ending that cell to the end of its row; a pipe table whose row has a tail is not converted
  to a list-table or an HTML table (refusal reason, no edit); aligning with the caret in a tail gives no
  edit. TABLE-102 no longer says a row with an extra cell is refused: the editor reads the same cells
  as the preview and keeps the rest as the tail. No approved requirement changed. Source:
  src/page/modules/markdownTable.ts (parse, serializePipe), tableConversion.ts (pipeGrid) and
  tableEditActions.ts (htmlTable, alignColumn); tests: test/page/modules/markdownTable.test.ts,
  tableColumnMove.test.ts, tableRowTailActions.test.ts, test/page/runtimeTableRowMove.test.ts,
  runtimeTableRowTail.test.ts and test/integration/realInput/tableRowTokens.ts.

### A table with a one or two dash delimiter row opens the cell editor (CR 278, QA271-04)

- SwRS-MDOKFSTUDIO-TABLE-001 (proposed, stable, not approved) amended: a delimiter cell is one dash or
  more with optional colons (/^:?-+:?$/), the delimiter line holding a pipe when a cell has fewer than
  three dashes, so a setext heading is still no table. The boundary table gains the ":--" / "--:" and
  "-" rows and the heading refusal row. TABLE-111 gains one boundary row: a short cell ":--" aligned
  right becomes "---:". No approved requirement changed. Source: parse in
  src/page/modules/markdownTable.ts; tests: test/page/modules/markdownTable.test.ts (also the TABLE-111 row),
  test/page/fmtableReqTable.requirements.test.ts and
  test/integration/realInput/tableShortDelimiter.ts.

### The preview table shows the buffer after an undo or a revert (CR 277, QA271-05 and QA271-06)

- SwRS-MDOKFSTUDIO-TABLE-119 (proposed, new, derives from StRS-MDOKFSTUDIO-TABLE-001, which is
  unchanged): an outside change (undo, redo, revert, another tool) over the source lines of the
  table whose cell editor the page has open lets the render of the buffer reach the page at once,
  releases the host edit without writing, and the content patch closes the cell editor without a
  save. A change elsewhere, text typed in the source and the preview's own saves still wait.
  SwRS-MDOKFSTUDIO-LIFE-069 (scenario added: a block the page rewrote is rebuilt by the next patch
  even when its host HTML is unchanged), SwRS-MDOKFSTUDIO-BLOCK-193 (the exception, with a
  depends_on link to TABLE-119) and SwRS-MDOKFSTUDIO-BLOCK-191 (a table cell editor releases the
  edit instead of keeping an error) amended, all proposed; TABLE-035 gains markers only. No approved
  requirement changed. Source: releaseCellEditorOnOutsideChange in src/session/features/blockEdits.ts
  (called by refreshPreview in src/session/hostEvents.ts), the recorded range in
  src/core/state/editLock.ts, the `cellEditor` flag of previewEditOpen (src/page/features/blockEditor.ts,
  src/core/protocol/pageToHost.ts) and ContentMorph.invalidate (src/page/modules/contentMorph.ts, called
  by switchTableCell in src/page/features/tableCellEditor.ts); tests: test/host/previewTiming.test.ts,
  test/core/state/editLock.test.ts, test/page/modules/contentMorph.test.ts,
  test/page/runtimeTableCellStale.test.ts, test/core/protocol/pageStateMessages.test.ts and
  test/integration/realInput/tableStaleRender.ts (real window, CI only).

### An undone row delete brings the comment mark back (CR 280, QA271-03)

- SwRS-MDOKFSTUDIO-REVIEW-119 (proposed, stable, not approved) amended: an undo or a redo whose
  change event reports unsaved changes shifts the lines followed in memory, then every thread is
  checked again starting from them (the dirty flag of a change event is the state before the change,
  so an undo back to the saved text still reports unsaved changes); a change flagged clean still
  drops them. SwRS-MDOKFSTUDIO-REVIEW-219 (proposed, new, derives from StRS-MDOKFSTUDIO-REVIEW-008
  and StRS-MDOKFSTUDIO-REVIEW-001): while a thread is orphaned and the document text changes, the
  orphan is checked again and, when its quote is found, is posted on the found lines with orphaned
  false; nothing is written. No approved requirement changed.
  Source: shiftForEdits and post in src/session/features/comments.ts; tests:
  test/session/reviewReqComments.requirements.test.ts, test/integration/commentAnchors.test.ts and
  test/integration/realInput/tableCommentUndo.ts.

### The cell editor is clamped to a narrow pane (CR 282, QA271-14)

- SwRS-MDOKFSTUDIO-TABLE-006 (proposed, stable, not approved) amended: the edited cell is at least 300 px wide,
  or as wide as the table's box allows in a narrower pane, never under 8em (a boundary scenario at 280 px with
  row handles, and a window resize measures the room again). SwRS-MDOKFSTUDIO-LAYOUT-023: wording only, the
  minimum width of the edited cell now points at TABLE-006. No approved requirement changed. Source:
  fitCellToRoom in src/page/modules/cellEditorRoom.ts and the selected-cell rule of
  src/core/preview/styles/editModeStyles.ts; tests: test/page/runtimeTableCellRoom.test.ts and the visual
  scenario table-editing/v29 (test/visual/capture_table_cell_room.py).

### A click on a field below an open, unchanged field editor is no longer lost (CR 281, QA271-07)

- SwRS-MDOKFSTUDIO-FMEDIT-019 (proposed, stable, not approved) amended: a new nominal scenario and a
  refusal table. Closing an unchanged value or key editor on the press moves the rows below it up, so
  the release lands on the common ancestor of the rows and the click was lost; the click now completes
  the press on the field cell (a primary press without modifier, remembered while an editor was open
  to another cell) and opens that field's editor in the same click. A changed value still saves and
  opens nothing in that click; a click without such a press opens nothing. No approved requirement
  changed. Source: installPageInput in src/page/features/pageInput.ts (a capture mousedown listener
  and the fallback of the properties click handler); tests: test/page/runtimeFrontmatterEditor.test.ts,
  test/integration/realInput/frontmatterFields.ts (RI-T44 part 3) and the replay
  271-c4-1-click-field-below-open-editor-is-lost.json and the visual scenario
  frontmatter-editing/v09 (test/visual/capture_frontmatter_click.py).

### Escape in a table cell cancels only that cell (CR 274, QA271-01)

- SwRS-MDOKFSTUDIO-TABLE-025 (proposed, stable, not approved) amended: Escape in a cell editor outside a
  composition drops the text typed in the open cell only; the cells left earlier in the session with Tab,
  an arrow key or a click keep their text, the table is saved with them (a final save, no
  previewEditCancel) and the preview shows what the buffer holds. With no such cell, Escape restores the
  table as before. TABLE-013 and TABLE-035 are unchanged in intent (related-requirement lines added).
  The Cancel button of the cell editor follows the same path as Escape. No approved requirement
  changed. Source: cancelTableCellEdit in src/page/features/tableCellEditor.ts (the edit flag
  keptCellChange); tests: test/page/runtimeTableCellEscape.test.ts,
  test/integration/realInput/tableEscape.ts and the visual check check_cell_escape_keeps_cells_left in
  test/visual/capture_table_escape.py (ArrowDown then Escape now saves the cell left).

### Front matter values in the text: inline code that holds = this.field shows the value (CR 273, GitHub #334)

- SwRS-MDOKFSTUDIO-CORE-079 (proposed, new, derives from StRS-MDOKFSTUDIO-CORE-001, which is
  unchanged): inline code that holds exactly = this.field or =this.field shows the value of that
  field of the document's own front matter as plain text (string and number as text, boolean as
  true or false, list joined with a comma and a space, object as one line of YAML, a nested field
  with this.a.b); a field without a value (absent, empty, null, through a scalar, no or invalid front
  matter) keeps the inline code as written with a dashed warning style and one warning diagnostic
  (at most 20 per render). Other inline code and fenced blocks are unchanged. No approved requirement
  changed. Source: src/core/render/frontmatterValues.ts (a tree pass of mystRenderer.ts),
  src/core/preview/styles/frontmatterValueStyles.ts; the value follows the front matter because each
  edit renders the document again.
  Round 2: the pass runs before the toc markers (an entry, the heading anchor and the entry link are
  built from the value); an empty object counts as without a value; an included file reads the front
  matter of the including document. Round 3: the form is shown as code by keeping a backtick inside
  the code (more backticks around it do not change its text); the writing skill and the CHANGELOG say so.

### SVG pictures: an svg fence and a raw svg block are drawn inline, themed (CR 272, GitHub #336)

- SwRS-MDOKFSTUDIO-DIAG-125, -126 and -127 (proposed, new, derive from StRS-MDOKFSTUDIO-DIAG-001, which
  is unchanged): an `svg` fence and a raw `<svg>` that fills a whole block are drawn inline after an
  allow-list sanitizer rebuilt them (no script, style, foreignObject, link, handler or external URL; ids
  and their references renamed per picture); the theme vocabulary (`--surface`, `--border`, `--text`,
  `--muted`, `--accent`, `--red`... from the `--studio-*` tokens) with an unknown variable in the text
  colour; a click in edit mode opens the source editor of the block. An `<svg>` inside a sentence is still
  dropped. Source: src/core/security/svgSanitizer.ts, src/core/render/svgPictures.ts,
  src/core/preview/styles/svgPictureStyles.ts; the final sanitizer now keeps the presentation attributes
  the picture sanitizer allows (html-sanitizer.ts); Auto width reads the declared width of the picture
  (widthMode.ts).
- Round 2 (inspector findings): DIAG-125 now also states that an svg inside a comment, a `$$` block, a code
  block or a raw HTML table is not a picture (SwRS-MDOKFSTUDIO-GFM-031 unchanged: a cell drops it), that a
  reference never leaves its picture, that a value is an allow-list (colours, `var()`, `url(#id)`,
  transforms; no scheme, no `image-set()`/`src()`), and that the placeholder holds a per-render random
  token. SwRS-MDOKFSTUDIO-TRUST-036 (existing, proposed) is now also implemented/tested by the value check
  the final sanitizer applies to the SVG presentation attributes it keeps (`isSafeSvgPresentationValue`).
- Round 3 (inspector findings): DIAG-125 gains two table rows: a comment or a `$$` block opens only at
  the start of a line (a `<!--` or `$$` in a sentence or a code span no longer hides a later code block's
  text or a later picture), and an author's aria-label is kept as text. The value check of TRUST-036 now
  applies only to the SVG attributes the final sanitizer did not already allow, and only on SVG elements:
  the aria-* attributes keep the rule of main everywhere (TRUST-036 text unchanged).
- SwRS-MDOKFSTUDIO-PALETTE-229 (unchanged, checked): the paste conversion still drops an `svg` element, so
  a pasted drawing never becomes a picture and nothing in the clipboard path changed.

### Harden the cell inline Markdown shown after Tab (CR 270)

- SwRS-MDOKFSTUDIO-TABLE-035 (proposed, verification notes only): new direct unit test
  test/page/cellInlineMarkdown.test.ts; the arrow-key scenario now loops over the four keys. Code
  (src/page/modules/cellInlineMarkdown.ts): a protocol-relative `//host` link target is dropped; `_` no
  longer opens or closes emphasis inside a word and a delimiter next to a space does not open or close
  (`snake_case_name`, `2 * 3 * 4` stay text); an unclosed delimiter stays literal.

### A wide table keeps its Auto breakout while a cell is edited (CR 269)

- StRS-MDOKFSTUDIO-LAYOUT-003 (approved, changed with the owner's agreement of 2026-11-10; approved_by and
  approved_at reset): an element whose source editor is open keeps the column width; a table whose cell
  is being edited keeps its Auto breakout.
- SwRS-MDOKFSTUDIO-LAYOUT-023 (proposed, updated): the "under edit" row splits into the source editor
  (column width) and the cell editor (keeps the breakout it had when the editor opened, the same in every
  cell the editor moves to; a table that fits the column stays in it; measured again only on a real resize).
  Before, the cell field, a textarea, made the table leave its breakout and shrink to the column while a
  cell was edited. Source widthMode.ts; new real-browser tests in test/page/tableBreakout.test.ts.
- SwRS-MDOKFSTUDIO-TABLE-035 (proposed, updated): the re-scroll after a layout pass that resizes the box
  under an open editor stays; it no longer says the table leaves its breakout.

### The cell left with Tab or an arrow key shows its new text (CR 268, GitHub #335)

- SwRS-MDOKFSTUDIO-TABLE-035 (proposed, updated): the cell the editor leaves with Tab, Shift+Tab or an
  arrow key shows the text just typed, rendered as inline Markdown, without a re-render; a new scenario
  covers a new row, a changed cell and an arrow key. Before, the cell showed the content captured when
  the editor opened in it (empty for a new row). New implementing file
  src/page/modules/cellInlineMarkdown.ts; tests in test/page/runtimeTableCellEditor.test.ts and the
  real-window scenario scenarioTableTab.

## 2026-11-06

### A document is editable whatever the trust (CR 264)

- StRS-MDOKFSTUDIO-TRUST-001 and SwRS-MDOKFSTUDIO-TRUST-001, -005 and -006 (proposed, updated): trust never
  makes a document read-only. In Restricted Mode and for a standalone file the Edit button, the palette,
  the checkboxes, the comments, the image paste and every write request work as in a trusted workspace;
  only the reads stay narrow (includes, resources, schema files, the citation list, PlantUML with Java).
  The read-only reasons "Editing requires a trusted workspace." and "Editing needs the file's folder ..."
  and the greyed Edit button are gone; "This file is read-only in VS Code." stays.
- Further SwRS (proposed, updated, except the ones named below): wording follows the two meanings, "restricted reads" for the narrowed
  reads and no refusal for trust; the standalone image pick and paste use the folder of the document as
  root. BLOCK-014, -017, -058, -124, -127, -156, -169, -174, -238, -240, -242, -243; CODE-017, -019, -025,
  -026; FMEDIT-051, -054; FMSCHEMA-019; GFM-021, -026, -027, -039; MYST-042, -045, -051, -078, -081;
  REVIEW-038, -044, -054, -069, -070, -071, -074, -081, -086, -171, -178, -186, -192; THEME-001, -038;
  TOOLBAR-058, -077, -079, -083, -113, -126; TRUST-002, -007, -011, -025, -065, -090.
  Also BLOCK-001, -205, FMEDIT-001, LIFE-026, -039, -127, -143, -169, -170, PALETTE-004, -010, -148, -183,
  -192, -196, TOOLBAR-013, -014, -094, -131.
  CODE-025, FMEDIT-051, GFM-026 and MYST-042 are superseded (their wording only follows the rename) and
  SwRS TOOLBAR-014 is a draft.
- Other StRS (proposed, updated): BLOCK-001, -006, -014, -016; CODE-004; FMEDIT-001, -008; GFM-003;
  MYST-009; PALETTE-002, -007, -013, -018; THEME-011; TOOLBAR-001, -009, -011; TRUST-004. StRS
  TOOLBAR-003 is a draft.
- Approved StRS-MDOKFSTUDIO-BLOCK-025, REVIEW-003, REVIEW-015 and TABLE-001 (changed with the owner's
  agreement of 2026-11-06): "read-only preview" becomes a file that VS Code itself holds read-only in
  BLOCK-025, REVIEW-015 and TABLE-001. REVIEW-003 deletes the reason "a read-only preview" from its list of
  reasons a change cannot be saved; it is not replaced. REVIEW-015 also adds "Every preview offers the thread
  controls, Restricted Mode and a file outside the workspace included". Their approval date is
  2026-11-06T01:44:30+01:00 and approved_by stays the owner. Approved StRS-MDOKFSTUDIO-REVIEW-001 changed
  only its generated link line to SwRS TRUST-001 (title), with no lifecycle or text change.
- Verification: test/session/blockReq.requirements.test.ts, checkboxRefusal.test.ts,
  reviewReqComments.requirements.test.ts, paletteReq.requirements.test.ts and test/host/fmtableReq.requirements.test.ts
  pass in `just check` (round 1); the visual scenarios trust-security/v01 to v03 and the real-window suites
  untrusted-suite.ts and standalone-suite.ts are compiled, run only by the real-window jobs.

### Round 2: the writer is told when VS Code keeps a file read-only (CR 264)

- SwRS-MDOKFSTUDIO-TRUST-001 (proposed, updated): every write path (label rename, thread reply and delete,
  find and replace, block save, move, cut, paste, drop, checkboxes, metadata save) checks that VS Code wrote
  the edit and answers "This file is read-only in VS Code." otherwise (helper applyWrittenEdits); a pasted
  image whose block save fails that way is deleted. The test titles of lifeReq.requirements.test.ts it
  quotes follow the rename; the PlantUML reference is DIAG-024 (DIAG-025 is superseded).
- SwRS-MDOKFSTUDIO-TRUST-005 (proposed, updated): same rule in its refusal table; a dropped Markdown file is
  not read for a title in a preview with restricted reads; a standalone document accepts any dropped file.
- SwRS-MDOKFSTUDIO-PALETTE-004 (proposed, updated): the drop rules above and the read-only refusal.
  PALETTE-192 (the picker no longer says "trusted") and PALETTE-213 (no "read-only" preview) follow the
  rename, as do REVIEW-038, -054, -081, TOOLBAR-001, TOOLBAR-012 (draft) and LIFE-143 (test title).
- StRS-MDOKFSTUDIO-BLOCK-001 and FMEDIT-008 (proposed, updated): the Edit button is not withheld for trust; a metadata edit is not refused for trust, only for a file that VS Code holds read-only.
- No approved requirement is changed in round 2: StRS BLOCK-025, REVIEW-003, REVIEW-015 and TABLE-001 already
  say that the writer is told.
- Kept names: the capture id `trust-security/r01-untrusted-read-only` and the stress scenario `untrusted-read-only` keep their names (stable ids that the registry, the site tests and the baselines use).
- Flush: promotion and demotion of a preview with an open page editor flush it first (TRUST-001, LIFE-143; tests "granting trust flushes the open page editor before the preview is replaced" and "removing the folder of a preview flushes its open page editor before the preview is replaced" in test/host/lifeReq.requirements.test.ts).
- Verification: ran locally: `just requirements-update` and `just requirements-lint` (exit 0), `tsc --noEmit`, and the unit tests pasteImageWrite, blockReq.requirements and inlineThread. Not run locally: `just check`, the render-based unit tests (host/lifeReq.requirements, including the two flush tests, and the other write-path suites: they time out on the first render in this worktree), integration, e2e and visual tests.

### Comments on a long document (CR 266)

- SwRS-MDOKFSTUDIO-REVIEW-216 (proposed, new): a quote over a line break of the source is highlighted.
  The page matches any run of whitespace of a text node with a space of the quote, so a paragraph, list
  item or cell wrapped over several lines of the source (as in the repository README) is highlighted
  instead of getting a badge. The length of the document was not the cause.
- Verification: test/page/modules/commentThreadsLongDocument.test.ts.

### Comment editor position, scroll and dismissal (CR 265)

- SwRS-MDOKFSTUDIO-REVIEW-217 (proposed, new): the new comment box and the thread popover with its
  reply box sit entirely inside the window (above their text near the bottom) and follow their text
  on scroll, even out of view.
- SwRS-MDOKFSTUDIO-REVIEW-218 (proposed, new): Escape, wherever the focus is, and a press outside
  close the editor, or ask Discard or Keep editing inside it when its text is not blank; no
  `window.confirm`.
- SwRS-MDOKFSTUDIO-REVIEW-044 and SwRS-MDOKFSTUDIO-REVIEW-021 (proposed, updated): the Escape and
  click rows point to the two new requirements; the vertical position of the popover is no longer
  unspecified.
- Decisions: Escape while the question shows means Keep editing; Cancel in the box closes without a
  question; a press on a highlight with a changed reply draft asks instead of switching.
- Verification: test/page/modules/commentEditorBehaviour.test.ts. No window test ran.

### The TOC follows the toolbar

- SwRS-MDOKFSTUDIO-TOOLBAR-037 (proposed, updated): the column is placed again when the animation of
  the toolbar rows ends. It kept the position of the previous state, above or far under the toolbar.
- SwRS-MDOKFSTUDIO-TOOLBAR-130 (proposed, updated): the layout is measured again when the animating
  mark goes, also after the load hint, instead of on a transition end event that never came.
- Verification: test/page/modules/toolbarCollapse.test.ts and test/visual/capture_toc_checks.py.

## 2026-11-05

### Reviewed release notes

- SwRS-MDOKFSTUDIO-CORE-078 (proposed, new): a version needs a valid notes file under
  `docs/releases-notes/`, checked by `just check`; the release publishes it and attaches its images.
  It replaces the notes generated by Copilot, so the text published is the text reviewed.
- SwRS-MDOKFSTUDIO-CORE-075 (proposed, updated): the version script keeps LF line endings on Windows.
- Verification: test/build/test_release.py and test/build/test_workflows.py.

## 2026-11-04

### Table row colours (CR 260)

- SwRS-MDOKFSTUDIO-CORE-077 (proposed, new): a table tints its heading, its even rows and the hovered
  row with translucent theme colours; the frontmatter properties table keeps no background.
- Verification: test/visual/capture_table_row_colours.py, with a real pointer in each page theme.

### A new preview keeps its focus (CR 259)

- SwRS-MDOKFSTUDIO-LIFE-151 (proposed, updated): new boundary scenario. The unlock of a closed preview
  only considers the groups open when it closed, so it never touches a new preview's group.
- Verification: test/host-vscode/groupFocus.test.ts, and the `stress` job in a real window.

### Real VS Code jobs on every push to main (CR 258)

- SwRS-MDOKFSTUDIO-CORE-076 (proposed, updated): the heavy jobs run on every push to main, not only
  on a version change, and never on a pull request. Without a version change `stress` stays advisory
  and `tag-release` creates no tag.

## 2026-11-03

### GitHub Copilot marketplace catalog (CR 255)

- SwRS-MDOKFSTUDIO-CORE-074 (proposed, updated): the packaging also provides the GitHub Copilot
  catalog `.github/plugin/marketplace.json`, named `markdown-okf-schema-studio` like the Claude Code
  marketplace, whose single entry points at the repository root (`./`, where the Agent Plugins
  `plugin.json` lives). New refusal row: the catalog must have the required fields and limits of the
  Copilot CLI `marketplace.json` reference and no `$schema` key.
- SwRS-MDOKFSTUDIO-CORE-075 (proposed, updated): `scripts/version.py` also writes the version to the
  plugin entry of the Copilot catalog, and the version commit contains five files instead of four;
  the drift check covers the catalog entry.
- Verification: test/build/test_plugin_manifests.py and test/build/test_release.py fail on the
  previous code (no catalog file; the version commit does not contain the catalog).

### An open cell editor stays in view when its table leaves the breakout

- SwRS-MDOKFSTUDIO-TABLE-035: the reveal of the open cell and its editor runs again after every
  Auto width layout pass. Opening a cell editor takes the table out of its Auto breakout, so the box
  narrows to the column after the first reveal and the editor could end past its right edge.
- Verification: test/page/runtimeTableCellEditor.test.ts "a layout pass that narrows the table box
  brings the open cell editor back inside it" fails without the call from the layout pass.

### Grid form card headers and footers

- SwRS-MDOKFSTUDIO-PALETTE-271: the Grid form writes each card's header and footer with the `^^^` and
  `+++` separators of a grid card, the syntax the renderer draws (it wrote `:header:` and `:footer:`
  options, which only a standalone card reads, so they were dropped).

### Every rendered syntax has a slash entry (CR 248)

- SwRS-MDOKFSTUDIO-PALETTE-273 (new, proposed): the Content tabs action (MyST and Full) inserts a `{tab-set}` of
  two tabs. SwRS-MDOKFSTUDIO-PALETTE-274 (new, proposed): the PlantUML diagram action (Full) inserts a
  `plantuml` fence. SwRS-MDOKFSTUDIO-PALETTE-275 (new, proposed): every syntax of the writing skill
  table has a slash entry or a documented exception.
- Verification: test/page/modules/slashSyntaxCoverage.test.ts fails on the previous code (no
  `tabs` entry and no `plantuml` entry).

### Restricted Mode images: test gaps (CR 251)

- SwRS-MDOKFSTUDIO-TRUST-002 (proposed, updated): Verification notes reworded (each clause says what it
  covers) and test/session/baselineDiff.test.ts added to `tested_in_files` (image of the workspace
  folder in the HEAD text of the side-by-side diff). No behaviour change.
- Verification: the new test fails when `pagePolicyRoot(preview)` is reverted to
  `preview.workspaceRoot` in src/session/features/baselineDiff.ts.

### A +++ line inside a container renders as text

- SwRS-MDOKFSTUDIO-MYST-101 (proposed): a `+++` line inside a MyST directive, a quote, a list item or an
  alert renders as text instead of throwing and failing the whole render; only a root-level `+++`
  stays a block break. The card footer separator (SwRS-MDOKFSTUDIO-MYST-100) is unchanged.
- Verification: test/core/render/blockBreakInContainer.test.ts.

### A document opens in preview mode, E switches to edit mode

- SwRS-MDOKFSTUDIO-LIFE-172 (proposed): a document always opens in preview mode (only the saved
  state of the same document, on a reload, keeps edit mode; the stored workspace edit mode is no
  longer applied at start), and E alone in the preview switches to edit mode. Changed
  SwRS-MDOKFSTUDIO-LIFE-170 (edit mode row and scenarios) and SwRS-MDOKFSTUDIO-TRUST-001 (edit mode at start). Markers in
  `src/page/runtime.ts`, `src/page/features/editMode.ts` and `test/page/runtimeOpenInPreview.test.ts`.

### The TOC rail keeps the text, the tooltips and other Escape handlers clear

- SwRS-MDOKFSTUDIO-TOOLBAR-133 (new, proposed, CR 250): under 760 px with the TOC on, the content
  keeps 16 px free for the rail, the overlay is placed 40 px lower than the column top so it stays
  clear of the toolbar tooltips, and Escape closes the overlay only when it comes from the overlay,
  the rail or no focused element and no other handler consumed it.
- SwRS-MDOKFSTUDIO-TOOLBAR-037 (changed): the narrow-pane scenario now narrows the content by the
  rail only; the Escape rule points to TOOLBAR-133.
- Verification: test/page/modules/tocColumn.test.ts, test/core/preview/previewStyles.test.ts,
  test/visual/capture_toc_rail.py and capture_toc_checks.py (scenarios toolbar-navigation/v28 and
  v29, renamed from "hidden-narrow" to "rail").

### A table row drag is checked end to end

- SwRS-MDOKFSTUDIO-TABLE-002 and SwRS-MDOKFSTUDIO-TABLE-007 (no change of behaviour): a simulated
  scenario drags the first body row of a table that breaks out of the margin below the last one,
  checks the saved table, renders the page again as the host does and checks the rows, the
  breakout and every handle on the real edges of the table.
- Verification: test/visual/capture_table_move.py, scenario
  table-editing/v27-row-move-breakout-table-auto-light-900.

### The MyST slash menu lists the version admonitions and icons

- SwRS-MDOKFSTUDIO-PALETTE-268 (new, proposed, CR 243): the MyST slash menu lists the version
  admonitions (versionadded, versionchanged, deprecated) and gives every admonition kind the icon
  of its preview callout; a version admonition writes `:::{versionadded} 1.0` with the version
  selected. The type popover is unchanged.
- SwRS-MDOKFSTUDIO-PALETTE-238 (changed): the admonition variants row names the version admonitions.
- Verification: test/page/modules/slashMenu.test.ts; visual scenarios palette-slash/v34-slash-myst-admonitions-light-900 and
  palette-slash/v35-slash-myst-admonitions-dark-900 (test/visual/slashAdmonitionScenarios.ts).

### Type picker on an alert or admonition type

- SwRS-MDOKFSTUDIO-PALETTE-269 (new, proposed, CR 244): with the caret on the type of a GitHub
  alert head or of a MyST admonition directive, a list of the types of that syntax with their
  icons opens above it (arrows move, Enter chooses, Escape closes); a choice replaces the type
  text only.
- Verification: test/page/modules/editPalette.test.ts and the simulated visual scenarios
  palette-slash/v36 to v39 (test/visual/admonitionTypePickerScenarios.ts).

### Card and grid forms in the MyST palette and the slash menu

- SwRS-MDOKFSTUDIO-PALETTE-270 and SwRS-MDOKFSTUDIO-PALETTE-271 (new, proposed): the Card and Grid
  buttons of the MyST palette, and the matching `/` menu entries, open a form (card title, header,
  footer, link; grid columns, gutter, number of cards) whose Insert writes a `{card}` or a `{grid}`
  of `{grid-item-card}` directives.
- The Grid form also edits each card's header, footer and link (Headers, Footers and Links fields,
  one entry per card separated by `|`), as the Card form does; more entries than cards keeps the
  form open.
- Verification: test/page/modules/cardGridDirectives.test.ts, test/page/runtimePaletteActions.test.ts.

### Code-block form for MyST code-block options

- SwRS-MDOKFSTUDIO-PALETTE-272 (new, proposed, CR 246): the Code-block (MyST) button of the MyST
  palette opens a form for the language, line numbers, emphasized lines, caption and name of the
  `{code-block}` directive at the caret, or of a new one; Apply writes it as one undo step and
  leaves the other options and the code unchanged; invalid values and YAML option blocks are
  refused.
- Verification: test/page/modules/codeBlockDirective.test.ts, test/page/runtimeCodeBlockPanel.test.ts,
  test/page/modules/editActions.test.ts, test/page/modules/editPalette.test.ts.

### Auto keeps a table in the column when its minimum widths fit

- SwRS-MDOKFSTUDIO-LAYOUT-044 (new, proposed): in Auto a table stays in the column when the sum of its
  column minimums fits (token column: widest cell, never wraps; prose column: about 24 characters;
  code block in a cell: natural width) and breaks out to its natural width otherwise.
- SwRS-MDOKFSTUDIO-LAYOUT-023 (changed): a table whose minimums fit is not widened.
- Verification: test/page/tableBreakout.test.ts.

### The TOC shows as a rail on a narrow pane

- SwRS-MDOKFSTUDIO-TOOLBAR-037 (changed): on a pane under 760 px with the TOC on, the column is no
  longer hidden. A rail on the right shows one tick per heading (current section highlighted);
  hover or focus on the rail opens the column as an overlay, closed 300 ms after the pointer and
  the focus left or on Escape; a click on a tick goes to the heading.
- Verification: test/page/modules/tocColumn.test.ts, test/core/preview/previewStyles.test.ts,
  test/visual/capture_toc_checks.py (scenarios toolbar-navigation/v28 and v29).

### Table handles follow the real edges of a table that breaks out of the margin

- SwRS-MDOKFSTUDIO-TABLE-002 and SwRS-MDOKFSTUDIO-TABLE-007 (proposed): the row and column handles are
  placed again each time the width mode measures the page, so a table that breaks out of the
  margin (or returns to the column) after the handles were placed, as after a row or column move
  rendered the page again, keeps them on its real left edge and top.
- Verification: test/page/runtimeTableRowMove.test.ts, scenario
  table-editing/v26-handles-breakout-table-auto-light-900.

### Option toggle button and option list continuation

- SwRS-MDOKFSTUDIO-PALETTE-267 (new, proposed, CR 241): the Option button of the GFM and MyST
  palettes (next to Checkbox) adds `( )` after the list marker of the touched lines, or `- ( ) `
  to lines without one, removes it from every line when all have one, replaces a task box, and is
  one undo step.
- SwRS-MDOKFSTUDIO-BLOCK-061 (proposed, updated): Enter at the end of an option item starts the
  next line with `- ( ) ` (a numbered item counts up), and Enter on an empty option item ends the
  list; the caret inside the marker leaves Enter native.
- Verification: test/page/modules/optionAction.test.ts, test/page/modules/textEditing.test.ts,
  test/page/runtimeBlockEditor.test.ts, test/page/runtimeEditPalette.test.ts, visual scenarios
  palette-slash/v30 to v33.

### Find and replace fields keep their native editing shortcuts

- SwRS-MDOKFSTUDIO-TOOLBAR-132 (new, proposed, CR 236): the native editing keys typed in the find or
  replace field (select all, copy, cut, paste, undo, redo, caret and word moves, Home, End, Shift
  with the arrows, delete a word) stop at the bar and keep their default action, so no page
  listener and no VS Code key forwarding acts on them. The bar's own keys are unchanged.
- Verification: test/page/modules/findBar.test.ts.

### Frontmatter properties table: collapse and expand

- SwRS-MDOKFSTUDIO-FMSCHEMA-090 (proposed): a toggle next to the Frontmatter properties title hides
  the table under its header and shows it again; the state holds across content patches and edits
  of the open document and is never stored, so a page load or a newly opened document shows the
  table.
- Verification: test/core/frontmatter/propertiesTable.test.ts, test/page/runtimeFrontmatterFields.test.ts,
  test/visual/frontmatterCollapseScenarios.ts.
- Owner decision after review: the toggle uses a down-pointing triangle when expanded and a
  right-pointing one when collapsed, not the Description column's left-pointing icon (SwRS-MDOKFSTUDIO-FMSCHEMA-090 verification notes).

### Restricted Mode shows images

- SwRS-MDOKFSTUDIO-TRUST-002 (proposed, changed): a read-only preview (Restricted Mode, or a file
  outside the workspace) shows images (png, jpg, jpeg, gif, webp, svg) from the folder of the
  document, even when that folder is the home folder or above, and from the workspace folder unless
  it is broad; the webview gets those folders as local resource roots. Includes and other
  resources stay in the folder of the document, dot-segment paths stay refused, a broad workspace
  folder serves nothing. Before, an image outside the folder of the document, or next to a
  document in the home folder, was refused.
- SwRS-MDOKFSTUDIO-TRUST-007 (proposed, changed): the webview roots of a read-only preview of a
  workspace document include the workspace folder for images. StRS-MDOKFSTUDIO-TRUST-004: rationale
  line updated to match.
- Round 2: the image rule is worded by file extension (any element), is checked again on the real
  path after symbolic links, and also applies in the side-by-side diff; TRUST-007 description says
  "unless that folder is broad".
- Verification: test/session/readOnlyImages.test.ts, test/session/readOnlyImagesSession.test.ts, test/session/readOnlyLocalRoots.test.ts,
  visual scenario trust-security/v04-read-only-images-light-900.

### Schema folder listing: a file added in the same clock step is found

- SwRS-MDOKFSTUDIO-FMSCHEMA-019 (proposed): the listing of a schema folder is no longer kept when
  the folder's modification time is less than 2 seconds old at the listing. File times advance in
  clock steps (about 15 ms on Windows, 2 s on FAT), so a schema file added in the same step left
  the folder's times unchanged and stayed invisible until the next change. Found by the Windows CI
  job (the test wrote two files in one step).
- Verification: test/node-services/schemaFiles.test.ts (new test: fails on the previous code,
  passes now; the caching test ages its folder so it no longer depends on the clock).

### PlantUML: a Windows drive path is refused as absolute

- SwRS-MDOKFSTUDIO-DIAG-054 (proposed): an include named by a Windows drive or UNC path (such as
  C:\diagrams\a.puml) is refused with the absolute-path reason (must be a relative path to a local
  file) instead of the URL reason; the known issue that described the old refusal is removed.
- SwRS-MDOKFSTUDIO-DIAG-068 (proposed): the absolute-path row of the {uml} file refusals names the
  Windows drive path, which now gets that message instead of could not be read.
- Verification: test/core/render/plantUmlIncludes.test.ts and test/core/render/plantUmlFile.test.ts
  pass on Windows (they build the absolute path natively) and on Linux; `just check` passes on both.

## 2026-11-01

### Side-by-side diff: a paragraph removed next to an edited one

- SwRS-MDOKFSTUDIO-REVIEW-010 (proposed): a hunk of lines only added or only removed is merged
  with the hunk next to it when only blank lines separate them on both sides (never across a
  heading or another non-blank line), so Myers no longer pairs a removed paragraph with the edited
  one through the blank line between them.
- SwRS-MDOKFSTUDIO-REVIEW-009 (proposed): a block inside one hunk keeps on its left only the block
  at the last commit that shares the most words with it (each kept by one block at most); the other
  blocks at the last commit of that hunk come back as removed cards in their source order.
- Verification: test/core/mapping/lineHunks.test.ts, test/page/sideBySideCards.test.ts,
  test/core/mapping/wordDiff.test.ts.

## 2026-10-31

### Side-by-side diff of changed blocks

- SwRS-MDOKFSTUDIO-REVIEW-010, -005, -006, -007, -008 and -009 (new, CR 147): the side-by-side diff of
  changed blocks. A Side-by-side button in toolbar row 4 (reading mode only, disabled in edit mode)
  turns each block changed since the last commit into a card: the block at HEAD on the left, the
  current block on the right, both rendered, removed and added words marked; an added block has an
  empty left side and a removed block comes back with an empty right side. REVIEW-010 line hunks with
  both sides, REVIEW-005 word diff, REVIEW-006 the host posts the HEAD rendering and the hunks,
  REVIEW-007 the two new messages and their validation, REVIEW-008 the button, REVIEW-009 the cards.
  The default (green bars) is unchanged. Verification: test/core/mapping/lineHunks.test.ts,
  test/core/mapping/wordDiff.test.ts, test/session/reviewReqIncoming.requirements.test.ts,
  test/session/baselineDiff.test.ts, test/core/protocol/hostToPage.test.ts,
  test/core/protocol/pageToHost.test.ts, test/page/runtimePageControls.test.ts,
  test/core/preview/previewStyles.test.ts, `just requirements-lint`; real-window scenario
  incoming-changes (review-annotations/r07-side-by-side-diff) written, not run (screen locked).
- SwRS-MDOKFSTUDIO-TOOLBAR-001 and SwRS-MDOKFSTUDIO-TRUST-001 (CR 147): the toolbar holds 15 buttons
  (row 4 has three) with the new Side-by-side button. Verification: test/core/preview/previewStyles.test.ts.

### Link list suggestions and warning in large workspaces

- SwRS-MDOKFSTUDIO-FMEDIT-010 (proposed): the list editor of a filename-stem link list warns only
  for a value outside every known stem (the index the table resolves links with, sent uncapped as
  a second row attribute); the dropdown suggestions start with the document's folder, then by
  folder distance, then alphabetically, deduplicated and still capped at 500.
- Verification: test/core/frontmatter/linkSuggestions.test.ts,
  test/core/frontmatter/propertiesTable.test.ts, test/page/runtimeFrontmatterFields.test.ts and
  the screenshot scenarios frontmatter-editing/v07-link-hint-known-stem-cream-900 and
  frontmatter-editing/v08-link-hint-known-stem-dark-900.

### Enter in a card's one-line editors

- SwRS-MDOKFSTUDIO-BLOCK-258 (proposed): in the editor opened on a card title, `:header:` or
  `:footer:` line, plain Enter saves and closes the editor as Done does, Shift+Enter and Alt+Enter
  insert nothing and Tab and Shift+Tab do nothing, so no blank line ends the card's options;
  new scenarios for Enter and for one-line paragraphs and headings that keep Enter as a new line.
  The renderer marks these parts `data-single-line` (a linked title is marked too);
  detection never uses the line range.
- SwRS-MDOKFSTUDIO-BLOCK-033 (proposed): the status hint of these editors reads
  "Enter: done · Esc: cancel" before the done key.
- Verification: test/page/runtimeCardOptionEnter.test.ts, test/core/render/gridCardTitleSourceLine.test.ts,
  test/security/html-policy.test.ts, and the visual scenario
  block-editing/v35-card-header-enter-commits-line-cream-900 (real key input), all passing;
  they failed on the previous code. Multi-line paste in these editors is unchanged.

### Radio choice lists: keyboard focus and the write guards

- SwRS-MDOKFSTUDIO-GFM-039 (proposed): the list, items and option paragraphs of a group are out of
  the Tab order (tabindex -1), so one Tab from the label lands on the selected option; after a
  choice the option of the same line and column gets the focus back once the content patch is
  applied; the open-editor guard runs on the press of an option, before the editor's blur, and the
  editor stays open; new refusal row for a file VS Code keeps read-only ('This file is read-only in
  VS Code.'), checked by comparing the text before and after the apply; the workspace.applyEdit
  path (no editor shows the document) is noted as untested.
- SwRS-MDOKFSTUDIO-GFM-021 (proposed): read-only file row for checkbox toggles, with the same
  untested note.
- SwRS-MDOKFSTUDIO-BLOCK-041 (proposed): new radio option row, the guard runs on the press; the
  checkbox row is unchanged (task checkboxes keep only the click guard).
- SwRS-MDOKFSTUDIO-LIFE-119 (proposed): a mapped block that already carries a tabindex keeps it.
- Verification: unit tests in test/core/render/radioGroups.test.ts, test/security/html-policy.test.ts,
  test/page/runtimeRadioGroups.test.ts and test/session/radioChoice.test.ts; screenshot scenarios
  gfm/v12 and gfm/v13; the real-window cases of test/integration/radioChoice.test.ts run in the
  heavy integration job (not run locally).

### Alert lazy continuation lines

- SwRS-MDOKFSTUDIO-GFM-009 (proposed): an alert now ends where its block quote ends under
  CommonMark 0.31.2 section 5.1, lazy paragraph continuation lines included, as GitHub renders it
  (checked through the GitHub Markdown API in gfm mode); it used to end at the first unquoted line.
  The boundary scenario and the line-mapping rows were rewritten: a lazy line is inside the
  admonition, which ends on the alert's last line, quoted or lazy; a blank line, a block start or a
  line after a quoted heading, code block, blank quote line or thematic break stays outside.
  SwRS-MDOKFSTUDIO-GFM-037 (superseded) is left as it was.
- SwRS-MDOKFSTUDIO-PALETTE-115 (proposed): a caret on a lazy line of an alert is in that alert (no
  edit without an argument, a type replaces that alert's head); a new alert inserted under a quoted
  or lazy line starts after a blank line. The render pass and the palette share one rule
  (`src/core/syntax/blockQuoteRange.ts`).
- Both follow GitHub (gh api markdown, gfm mode) on the edge cases: any list marker on a lazy line
  ends the alert, a lazy `===`, `--` or delimiter row stays paragraph text, a quoted table closes
  the paragraph, HTML blocks of kinds 1 to 5 end on their end marker and a lone tag (kind 7) cannot
  interrupt a paragraph. A lazy MyST block break `+++` stays paragraph text too (it used to reach
  the block-break path inside the admonition and stop the render). Other MyST-only block syntax on
  a lazy line (comment, target, footnote definition, math block) keeps its MyST meaning inside the
  admonition, where GitHub shows text; GFM-009 says so. The palette finds no alert head inside
  fenced code.
- Verification: unit tests in test/core/render/alertLazyContinuation.test.ts,
  test/core/render/alertSourceLines.test.ts and test/page/modules/alertLazyEditAction.test.ts.

### Hiding comments hides every review mark

- SwRS-MDOKFSTUDIO-REVIEW-152 (proposed) widened from the chips to every review mark: while the
  Comments button is off or `preview.showComments` is false, the highlight colour and the dotted
  underline go (the quoted text stays as plain text), badges and the Orphaned comments box are not
  displayed, a click or Enter on a former highlight opens no popover and acts as on plain text
  (reveal the source line, edit the block in edit mode), highlights leave the Tab order and come
  back on Show, and an open popover closes. Title, description, scenarios and verification notes
  follow. The owner agreed on 2026-10-31.
- SwRS-MDOKFSTUDIO-REVIEW-021 (proposed): the popover opens only while comments are shown.
- Verification: unit tests in test/core/preview/previewStyles.test.ts,
  test/page/modules/commentThreads.test.ts and test/page/runtimeCommentsHidden.test.ts; visual
  scenarios review-annotations/v29 and v30 (light, dark); the real-input scenario
  `scenarioHiddenReviewMarks` runs in the heavy integration job (not run locally).

### Replace all and a link target that repeats the query

- SwRS-MDOKFSTUDIO-TOOLBAR-012 (draft): the source text the reader cannot see (link and image
  targets and titles, a whole inline image with its alt text, reference definition lines) is left
  out of the source occurrences. A match in a link label whose target repeats the text is now
  replaced and the target kept; before, the whole block was skipped. Autolinks, links in code
  spans and links or definitions in fenced code blocks (or a definition indented as code) stay
  counted; no link inside a link. New boundary rows and verification notes; the real-window
  scenario test/integration/findInPreview.test.ts now expects the link label replaced.
- Added SwRS-MDOKFSTUDIO-TOOLBAR-131 (toolbar-navigation, `proposed`, derives from
  StRS-MDOKFSTUDIO-TOOLBAR-003): with the replace row open, the page asks the host for a dry run
  of Replace all (`previewFindReplace` with `dryRun: true`) 150 ms after each search, row opening
  or content refresh, and the note counts the matches that cannot be replaced before any click.
  Stale and refused answers keep the page's count; no request while the row is closed. The
  request holds no replacement text, so its length never stops it.
- Verification: unit tests in test/core/edits/findReplace.test.ts,
  test/page/modules/findBar.test.ts, test/core/protocol/pageToHost.test.ts and
  test/session/reviewReqThreads.requirements.test.ts; `just check` and
  `okfreq validate --check-links` pass.

### Body text keeps clear of the floating toolbar

- Added SwRS-MDOKFSTUDIO-LAYOUT-043 (layout-width, `proposed`, derives from
  StRS-MDOKFSTUDIO-LAYOUT-004): when the floating toolbar overlaps the text column at the top of a
  document whose first block is running text, the runtime publishes the toolbar's rectangle inside
  the column (`--sphinx-preview-toolbar-float-width` / `-height`), an invisible right float of that
  size makes the text of the first blocks wrap around the toolbar, and every other top-level block
  (tables, figures, code, notes, block editor frames) within its reach starts below it; 0 beside the
  column, under an interactive first element, under a first block that is a box and in a document
  with an aligned image, figure or table. Top-level headings clear left or right aligned images,
  figures and tables (MyST `:align:` or HTML `align`) before them, never the toolbar float.
- SwRS-MDOKFSTUDIO-LAYOUT-011 (proposed): the known issue on non-interactive first elements points
  to the new requirement.
- Verification: unit tests "CR 226" in test/page/modules/firstClearance.test.ts and the headless
  visual scenarios layout-width/v88, v89 and v90 (test/visual/toolbarFloatScenarios.ts).

### Radio choice lists

- Added SwRS-MDOKFSTUDIO-GFM-039 (gfm, `proposed`, derives from StRS-MDOKFSTUDIO-GFM-003): a run
  of at least two list items that start with `( )`, `(x)` or `(X)` renders as a radio group
  (role="radiogroup", role="radio", aria-checked, roving tabindex, labelled by the paragraph above
  the list), and a click or Space / Enter on an unselected option writes `(x)` on it and `( )` on
  the old selection in one undo step, through the checkbox toggle path and its guards.
- SwRS-MDOKFSTUDIO-GFM-027 (proposed): the toggle message may carry the options of a radio group;
  new refusal rows for a malformed group and for a group on another message type.
- Verification: unit tests in test/core/render/radioGroups.test.ts,
  test/core/edits/radioSelect.test.ts, test/page/runtimeRadioGroups.test.ts and
  test/session/radioChoice.test.ts; the real-window test test/integration/radioChoice.test.ts runs
  in the heavy integration job (not run locally).
- SwRS-MDOKFSTUDIO-GFM-039: the host refuses a choice whose positions are not one run of
  consecutive radio items of one list; a numbered radio list keeps its numbers; the screenshot
  scenarios gfm/v10-radio-plan-cream-900 and gfm/v11-radio-plan-dark-900 verify the rendering.
- SwRS-MDOKFSTUDIO-GFM-027: the criteria line names radioGroup.
- SwRS-MDOKFSTUDIO-CORE-073 (proposed): the writing skill's families include radio choices in a
  plan.

### A block editor in a grid card

- Added SwRS-MDOKFSTUDIO-BLOCK-257 (block-editing, `proposed`, derives from StRS-MDOKFSTUDIO-BLOCK-001):
  while a block editor is open in a card, the card widens and pushes the other cards of its row
  aside, the edition palette stays in the flow above the text box (wider than the card if needed,
  with a maximum height and a vertical scroll) and the text box keeps a readable minimum width.
  Verification: `okfreq validate --check-links`, `lint --check` and `update-coverage --check`
  pass; the headless visual scenarios `block-editing/v23` to `v26` measure the layout.

### The host does not post an empty list from a failed read (hardening)

- SwRS-MDOKFSTUDIO-REVIEW-012 (proposed): new refusal scenario and statement clause. A read of
  an existing comments file that fails (busy, denied, interrupted) posts nothing, so the page keeps
  its threads and an open popover; only a missing file posts the empty list. Before, any read error
  counted as "no comments file", so a failed read could close an open popover. This hardens that
  path; it is not the proven cause of the review-threads stress flake, which most likely came from
  the delete-then-move gap of the file rename, fixed separately (test/host-vscode/fileRename.test.ts).
- Verification: test/session/reviewReqComments.requirements.test.ts (two new tests); `just check`.

## 2026-10-30

### The bundle is readable by any OKF v0.2 consumer

- All requirements: the okfreq lifecycle field is renamed `req_lifecycle` (`lifecycle.field` in
  `config.yml`), so it no longer competes with the OKF lifecycle. Each requirement gains the
  generated OKF `status` (section 5.4), an approved one the generated OKF `verified` event of its
  owner approval in ISO 8601 (section 5.2), and a generated `### Links` section with Markdown links
  for its relations (section 6.1). The approval date `approved_on` becomes the ISO 8601 datetime
  `approved_at`. The schemas declare the projection: the `x-okf-status-projection` mapping of
  `req_lifecycle` and a `link-projection` label in the `x-okf-link` of each relation field;
  `status` and `verified` are `generated_fields`. okfreq (okf-schema 0.17) applies it natively on
  `update-coverage` and `lint`; the rules are in `requirements/guidelines/project.guidelines.md`.
  No requirement content changed.
- This log: every heading is now an ISO 8601 `## YYYY-MM-DD` date, newest first, one per date; the
  former parenthesized topics are `###` sub-headings.
- Verification: `just requirements-lint` passes; `okf-schema validate --path requirements/tiers`
  passes; the OKF Studio validator reports 0 errors, 0 warnings, 0 broken links and 1 orphan
  (StRS-MDOKFSTUDIO-LIFE-019, which no SwRS derives from).

## 2026-10-29

### Studio in the VS Code Agents window

- SwRS-MDOKFSTUDIO-LIFE-171 (new, proposed): the manifest declares `capabilities.agentsWindow.supported`
  true, so VS Code enables the installed extension in its Agents window without a user setting.
  The declaration lives in package.json, which carries no marker: `annotation_exemption` with that
  reason. Verification: test/security/trustReq.requirements.test.ts.
- SwRS-MDOKFSTUDIO-TRUST-001: new rows under "Trust granted or a folder added while a preview is
  open": a read-only preview becomes writable on the same panel, with its reading state, when a
  workspace folder that holds its file is added; a preview of another file stays read-only; the
  active preview stays active. Before, only a trust grant promoted a preview, so a preview opened
  before the Agents window mounted the session folder stayed read-only.
  Verification: test/host/lifeReq.requirements.test.ts.
- SwRS-MDOKFSTUDIO-LIFE-143: removing a workspace folder no longer closes the previews of its files.
  The old session and its render queue, watchers and Problems entries are still disposed; the same
  panel shows the file in a read-only session (or in a session of another folder that holds it),
  and becomes writable again when a folder that holds the file is added. Decided for the Agents
  window, where each agent session switch removes the folder; it applies to the main window too.
  Verification: test/host/lifeReq.requirements.test.ts, test/integration/workspaceDisposal.test.ts
  (its assertion changed from "the preview is disposed" to "the tab stays, read-only").

### A click in the body of a GitHub alert opens the whole alert

- SwRS-MDOKFSTUDIO-GFM-009: new nominal scenario "A click in the body of an alert opens the whole
  alert". The admonition of a rewritten alert carries `data-okf-github-alert`; the page edits a
  block inside it (a paragraph, a list) as the whole alert, from the marker line to the last quoted
  line, before any list around it. Before, only the clicked paragraph opened.
  Verification: test/session/alertBlockEditOpen.test.ts, visual scenario
  gfm/v09-alert-body-opens-whole-alert-dark-900.
- SwRS-MDOKFSTUDIO-BLOCK-014: the nominal scenario and the table name the GitHub alert. The claim
  that a click on the body of a MyST admonition opens the complete directive did not hold (only the
  paragraph opens; a click on the title opens the directive): it is now a "Known issue".

### Cmd/Ctrl+F from an editor field opens the find bar at once, CR 196

- SwRS-MDOKFSTUDIO-TOOLBAR-009: the page now takes Cmd/Ctrl+F in a field of an open block, table
  cell or frontmatter editor too, and opens the find bar at once with its field focused (the query
  starts with the text selected in that field). Before, the page left the key to VS Code, whose key
  binding opened the bar one host round trip later; the keys typed in that gap went into the field
  and, through the blur commit, into the Markdown. The host's find command while the focus is in
  the bar changes nothing (no new focus, the query is not selected again); Cmd/Ctrl+F in the bar
  selects the query again. Any other field of the page (a comment box, a palette or panel control)
  behaves the same. Escape after the blur committed a block or table cell editor whose final save is
  on its way does not give the focus back to that editor's field. The boundary row "the key is left
  to the field; the bar does not open" is replaced. Verification: test/page/modules/findBar.test.ts,
  test/page/runtimeFindFromBlockEditor.test.ts, test/integration/findInPreview.test.ts.
- SwRS-MDOKFSTUDIO-BLOCK-047: new row "Cmd/Ctrl+F in the text box" under "Leaving the text box"; the
  blur on an unchanged existing block is now tested.

### Find in preview in the stress plan, CR 190

- SwRS-MDOKFSTUDIO-TOOLBAR-009, SwRS-MDOKFSTUDIO-TOOLBAR-012: verification notes only. The
  real-window find scenario (cream and dark, with replace all) is now repeated by the `stress` CI
  job as `find-in-preview`, so a timing race such as a late block editor focus shows up as a stress
  failure. No behaviour, assertion or timeout changed.

### Re-run recovery used the artifacts of the first attempt

- SwRS-MDOKFSTUDIO-CORE-076: extended (still proposed). After "Re-run failed jobs", a download by a
  fixed artifact name returned the attempt-1 artifact, so the merged report and the Pages site could
  use stale reports. Every artifact name of `ci.yml` now ends with `-attempt-<n>`; `visual`,
  `integration` and `report` output their artifact name and every consumer downloads that output
  (Pages through `reports_artifact`); `scripts/select_e2e_run.py` and `just site-from-run` pick the
  newest attempt of `studio-reports`. `scripts/e2e-campaign.mjs report` no longer applies the two-hour
  stage gap when both stages carry the same run id pinned by the CI workflow.
  Verification: test/build/test_workflows.py, test/build/test_select_e2e_run.py,
  test/site/e2eCampaign.test.ts.

### A version change is tagged only after a green heavy run

- SwRS-MDOKFSTUDIO-CORE-076: retitled and extended (still proposed). Nothing required a green heavy
  run of the release commit before `tag-release` tagged it, so the Pages deploy of the tag fell back
  to running the whole suite. A push to main that changes the version now runs `integration` and
  `stress` in its own run (`release-check`, `scripts/version.py --bump-since`); `tag-release` needs
  `checks` and both heavy jobs and tags only when all three succeeded; otherwise, on a version
  change, it writes why (each result and the re-run command) to the job summary and fails, also when
  an integration failure has failed `checks`.
  Pages reuses the reports of that run, and `scripts/select_e2e_run.py` also accepts that push run.
  Verification: test/build/test_workflows.py, test/build/test_release.py,
  test/build/test_select_e2e_run.py.

## 2026-10-28

- SwRS-MDOKFSTUDIO-LIFE-039, SwRS-MDOKFSTUDIO-LIFE-062, SwRS-MDOKFSTUDIO-FMSCHEMA-067 (CR 135 T24,
  pure refactor, behaviour unchanged): the render queue moved to `src/core/render/buildQueue.ts`
  (host-neutral); the session layer reaches the canonical path, the source check, the user name, the
  render queue and the direct watches of linked targets through the `HostPaths`, `RenderQueues` and
  `LinkedTargetWatcher` ports (Node implementations in node-services, in-memory ones in host-memory);
  `fileLinkTypes.ts` breaks the `fileLinks` / `okfFrontmatter` cycle; the session-to-node-services
  exception list of `.dependency-cruiser.cjs` is empty. Verification:
  test/host-memory/memoryHostSession.test.ts, `just check-boundaries`, `just check`.
- SwRS-MDOKFSTUDIO-FMSCHEMA-046, SwRS-MDOKFSTUDIO-LIFE-004, SwRS-MDOKFSTUDIO-LIFE-038,
  SwRS-MDOKFSTUDIO-LIFE-039, SwRS-MDOKFSTUDIO-LIFE-049, SwRS-MDOKFSTUDIO-LIFE-071,
  SwRS-MDOKFSTUDIO-LIFE-094, SwRS-MDOKFSTUDIO-TABLE-076, SwRS-MDOKFSTUDIO-TABLE-080,
  SwRS-MDOKFSTUDIO-TRUST-001, SwRS-MDOKFSTUDIO-TRUST-007, SwRS-MDOKFSTUDIO-TRUST-022 (CR 135 T26,
  pure refactor, behaviour unchanged): the 700+ line modules are split and their `@implements_req`
  markers moved with the code: `fileLinkAnnotations.ts` (out of `fileLinks.ts`),
  `pageDocument.ts` (the page-document base class of `rendering.ts`), `tableConversion.ts` (out of
  `markdownTable.ts`), `sessionFactory.ts` (session creation out of `previewManager.ts`); the
  message types of `pageToHost.ts` and the types of `editPalette.ts` moved to
  `pageToHostMessages.ts` and `editPaletteTypes.ts` (no markers). Requirement texts unchanged; only
  the generated source lists. Verification: `just requirements-update`, `just check`.
- SwRS-MDOKFSTUDIO-CORE-074, SwRS-MDOKFSTUDIO-CORE-075 (CR 160, new, proposed): the writing skill is
  packaged as an agent plugin (Claude Code, Agent Plugins 1.0.0 for Copilot, VS Code and Codex, Codex
  marketplace) over the single `skills/` folder, kept out of the VSIX, and `scripts/version.py` writes
  the package version to every plugin manifest. Verification: test/build/test_plugin_manifests.py,
  test/build/test_release.py, `claude plugin validate . --strict`.

### CI skipped tagging and release on main, CR 172

- SwRS-MDOKFSTUDIO-CORE-076: new, proposed. On a push to main the manual heavy jobs are skipped, so
  `tag-release`, `release` and `pages` inherited a false success() and never ran. They now use
  `!cancelled()` with an explicit `needs.<job>.result` check.
  Verification: test/build/test_workflows.py.

### Paragraph of a GitHub alert opens the editor on the wrong lines, CR 171

- SwRS-MDOKFSTUDIO-GFM-009: new boundary scenario "Every block keeps the lines of the document".
  The alert pass rewrites `> [!NOTE]` into a longer MyST admonition before parsing and nothing
  mapped the lines back, so the body of an alert was one line late and every block after an alert
  one line later per alert (README: the paragraph of the second alert, lines 40-41, rendered as
  42-43; a click opened, and Done would have overwritten, the blank line and the next heading). The
  pass now returns the source line of every rewritten line and a tree pass maps the positions (and
  the `data-line` attributes the grid pass already set) back to the document; an admonition ends on
  its last quoted line. The existing claim "later source line numbers are unchanged" now holds.
  Verification: test/core/render/alertSourceLines.test.ts, test/session/alertBlockEditOpen.test.ts.
- SwRS-MDOKFSTUDIO-CORE-003, SwRS-MDOKFSTUDIO-MYST-096: verification notes name the new tests (an
  unclosed fence after an alert now reports and shows its own line).

### A late block editor leaves the focus in the find field, CR 169

- SwRS-MDOKFSTUDIO-BLOCK-255 (new, proposed): a block editor whose source reaches the page after
  another text field outside it took the focus (the find field, opened with Cmd/Ctrl+F right after
  the click that opened the editor) is built without taking the focus, so the search text no longer
  lands in the Markdown source (heavy CI on eca17c42, find-in-preview: "Timed out waiting for the
  match count" and "Save or cancel the open edit before replacing."). Verification:
  test/page/runtimeBlockEditor.test.ts.
- SwRS-MDOKFSTUDIO-TOOLBAR-012: the real-window find check runs in edit mode (the suite leaves it
  on), where its click on the title opens the title's block editor. It now waits for that editor
  to hold the focus, closes it with Escape and waits for no editor before Cmd/Ctrl+F; its waits
  report the page and host state on failure. Verification: test/integration/findInPreview.test.ts.

### Table bar above the row handles, CR 168

- SwRS-MDOKFSTUDIO-TABLE-064: the table bar is positioned in the flow with a z-index above the row
  and column handle layer, so a handle that lands on a button of the bar (heavy CI real-input
  scenarioTableStructure: "Delete selected column" was intercepted by the row 1 handle) no longer
  takes the press. Verification: test/core/preview/previewStyles.test.ts,
  test/visual/capture_table_menu.py.

### Table bar inset after the reveal, CR 167

- SwRS-MDOKFSTUDIO-TABLE-064: the inset of a table bar that opens under the five-row preview
  controls is decided before the reveal, so a bar that wraps left of the controls no longer also
  scrolls the page (the selected cell moved 105 px in the heavy CI real-input scenarioTableToolbar).
  Verification: test/page/runtimeTableCellEditor.test.ts.

### Edit figure button clear of the preview controls, CR 161

- SwRS-MDOKFSTUDIO-PALETTE-153: in a narrow pane (about 420 px) a figure shorter than the five-row
  preview controls left no room below them, so the Edit figure button stayed under the "Fold all
  sections" button and could not be pressed (heavy CI integration, editToolbarCover). The button now
  sits left of the controls in that case. Verification: test/page/figureEditButtonClearance.test.ts,
  visual scenario palette-slash/v29-edit-figure-button-narrow-cream-420.

### Ctrl+/ toggles a plain comment

- SwRS-MDOKFSTUDIO-PALETTE-266 (new), SwRS-MDOKFSTUDIO-REVIEW-160,
  SwRS-MDOKFSTUDIO-PALETTE-083: Ctrl+/ (Cmd+/) toggles a plain `<!-- … -->` comment on the touched
  lines instead of a TODO comment; the shortcut belongs to a new shortcut-only `comment` action,
  and the TODO action and its tooltip have no shortcut. A TODO or THREAD comment line is left alone
  by the shortcut. Verification: `just requirements-update`, `just check`.

### Toolbar motion

- SwRS-MDOKFSTUDIO-TOOLBAR-129 (new, proposed, CR 162): the tooltip bubbles of the floating toolbar,
  the edit bar and the table menu share one slide-in (6 px from the left, 120 ms fade); the edit
  bar's own 3 px drop is replaced. Verification: test/core/preview/previewStyles.test.ts.
- SwRS-MDOKFSTUDIO-TOOLBAR-130 (new, proposed, CR 162): rows 2 to 5 of the toolbar unroll and roll
  up as one block (160 ms), and a panel that opens its preview with the toolbar saved as collapsed
  shows a load hint once (rows open for 700 ms, cancelled by a press, saved choice unchanged, not
  replayed on refresh, reload, patch or when the panel follows another document; a click on the
  chevron during the hint keeps the open rows); reduced motion turns all of it off.
  SwRS-MDOKFSTUDIO-CORE-050 and TOOLBAR-007 are unchanged. Verification:
  test/page/modules/toolbarCollapse.test.ts, test/page/runtimeToolbarHint.test.ts (state snapshots
  keep the "hint shown" mark), test/core/preview/previewStyles.test.ts.

### Find in preview: replace-all check waits for the host

- SwRS-MDOKFSTUDIO-TOOLBAR-012: the real-window replace-all check now waits for the host's answer
  before reading the status note (it could read the transient "Replacing..."). Test only, no
  behaviour change. Verification: test/integration/findInPreview.test.ts.

### Structural keyboard navigation

- SwRS-MDOKFSTUDIO-BLOCK-254 (new, CR 157): with edit mode on and no editor open, ArrowRight moves
  the keyboard selection one level down (a table to its first cell, an admonition, card or tab to its
  first inner block, the whole page to its first block), ArrowLeft and Escape one level up, the four
  arrows walk the cells of a selected table without wrapping, Escape returns to the table block and
  Enter opens the cell editor; the selected cell is outlined and announced. Verification:
  test/page/modules/structuralCursor.test.ts, test/page/runtimeStructuralNavigation.test.ts, visual
  scenarios block-editing/v20 and v21, test/integration/realInput/blockKeys.ts.

### Empty document started from the keyboard

- SwRS-MDOKFSTUDIO-BLOCK-253 (new, proposed, CR 156): in edit mode on an empty document the Start
  writing button is the keyboard selection (selection marker and ring), Enter and Arrow Down open
  the new-block editor as a click does (also when the focus is on the body, the preview, the
  edit-mode toggle or the button itself), and the hint "Enter to create a new block" sits under it
  in the editor hint typography. The Enter shortcut row of SwRS-MDOKFSTUDIO-BLOCK-041 is unchanged.
  Verification: test/page/runtimeEmptyDocumentStart.test.ts, test/visual/capture_start_hint.py
  (scenarios layout-width/v86 and v87, 700 px).

### A click in a MyST tab panel edits the whole tab item

- SwRS-MDOKFSTUDIO-MYST-098 (text unchanged, implementation fixed): the blocks inside a tab
  panel carry no source line of their own, so a click on the shown panel in edit mode opens the
  whole `{tab-item}` in the Markdown editor instead of the inner paragraph alone. A table (so no
  row or column handles), a code block, a card, a grid and a nested tab set in an item are no
  blocks of their own either: a click in a nested set edits the outer item. A comment, a TODO
  comment and a THREAD in a panel keep their own source line range, so replying to or deleting
  a thread and anchoring a comment still work. Verification: test/core/render/cardsTabs.test.ts,
  test/visual/cardsTabsScenarios.ts, test/integration/mystBlocksWindow.ts.

### Front matter change bars

- SwRS-MDOKFSTUDIO-REVIEW-215 (new, CR 155, `proposed`, derives from StRS-MDOKFSTUDIO-REVIEW-017,
  relates to SwRS-MDOKFSTUDIO-REVIEW-195 and SwRS-MDOKFSTUDIO-REVIEW-207): a front matter field
  changed or added since HEAD gets its own change bar on its properties table row; a removed
  field adds a range on line 1 so that the table as a whole gets one bar when no row has one.
  Before, the table was the block of line 1 only, so a change in a field showed no bar. The
  approved requirements were not touched. Verification: test/core/frontmatter/frontmatterChanges.test.ts,
  test/core/frontmatter/propertiesTable.test.ts, test/page/modules/incomingChanges.test.ts and the
  visual scenarios review-annotations/v27 and v28.

### Five-row floating toolbar

- SwRS-MDOKFSTUDIO-TOOLBAR-001 and StRS-MDOKFSTUDIO-TOOLBAR-001 (updated, CR 153): the floating
  toolbar has five rows of at most three buttons (Refresh, Edit, collapse; Anchor, Back, Next;
  Theme, Zoom out, Zoom in; Width, Table of contents; Fold, Diff, Comments). It is 102 px wide
  instead of 198 px, and never wider than 134 px, so it no longer covers the column handle strip
  of a table under the first heading in the 1400x900 integration window (boundary scenario,
  checked by test/integration/tableMoves.ts and the width check of the visual layout checks).
- SwRS-MDOKFSTUDIO-TABLE-064 (updated): a table bar that opens under the preview controls at the
  top of the page gives up the width they cover, so its buttons wrap left of them (the taller
  toolbar covered the Delete selected column button of a table under the first heading).
- SwRS-MDOKFSTUDIO-MYST-081 (updated): the warning banner reserve is the three-button width in both
  toolbar states (124 px). SwRS-MDOKFSTUDIO-LIFE-049 (updated): the pending overlay sits 192 px
  from the top under the expanded toolbar.
- SwRS-MDOKFSTUDIO-TOOLBAR-005, SwRS-MDOKFSTUDIO-TOOLBAR-007, SwRS-MDOKFSTUDIO-LIFE-170,
  SwRS-MDOKFSTUDIO-TRUST-001, SwRS-MDOKFSTUDIO-THEME-038, SwRS-MDOKFSTUDIO-LAYOUT-020,
  StRS-MDOKFSTUDIO-THEME-011, StRS-MDOKFSTUDIO-LAYOUT-003 and StRS-MDOKFSTUDIO-LAYOUT-006
  (updated, wording): the Fold button is on row 5, Zoom on row 3, Width on row 4, the collapse
  button hides rows 2 to 5; the read-only toolbar keeps the same five rows with 14 buttons.
- SwRS-MDOKFSTUDIO-TABLE-007 and SwRS-MDOKFSTUDIO-TABLE-002: the scenario rows "the floating
  toolbar lets a table drag through" go with their CSS rule; the narrow toolbar keeps the handle
  strip clear instead (TABLE-007 verification note: the strip is not under the toolbar).
- SwRS-MDOKFSTUDIO-PALETTE-021 (fix to the specified behaviour, verification note): a code block
  taller than the pane, opened scrolled, whose bar sticks under the band (`data-sphinx-palette-top`)
  is no longer revealed by the anchor pass, which scrolled the page up to the reading offset
  (src/page/features/scrollCore.ts). A frame that grows taller than the pane after it opened now
  gives back the distance reserved at open for its stuck bar, so the bar stays attached to the
  frame; at the top of the page the bar's reserve is no longer capped at one bar height, so the
  bar stays above the frame under the taller toolbar (visual palette-slash/v04 and v28;
  src/page/features/editorChrome.ts).
- Approval: the owner (`gaetan@xeberon.net`) approved changing the toolbar requirements for this
  layout on 2026-10-28. None of the requirements changed above is `approved` (all are `proposed`,
  SwRS-MDOKFSTUDIO-TOOLBAR-005 is `draft`), so no `approved_by` / `approved_on` field changes.

### Lifecycle meanings, owners and approval locks

- Moved every `draft` requirement to `proposed` (466 StRS and SwRS): each one is implemented
  and linked, and `draft` now means a proposal not implemented yet. No requirement is
  `approved`: approval is the owner's decision.
- `config.yml` uses the okfreq 0.16 names: `tiers` instead of `levels`, and `lifecycle.field`
  instead of repeating the values, which now come from `base.schema.yaml`. StRS have
  `approval_lock: true`, SwRS `false`; both tiers name the owner, and
  `default_owner_email` is generated into every requirement.
- `base.schema.yaml` describes each lifecycle state and adds `owner_email`,
  `default_owner_email`, `approved_by` and `approved_on`. The installed requirements
  guideline was refreshed with `okfreq init --force`.
- Needs okf-schema 0.16.0 or later: earlier releases reject `default_owner_email` in
  `generated_fields` and do not read `tiers`.

### Vega-Lite and Vega charts, the Full palette mode

- SwRS-MDOKFSTUDIO-DIAG-121 (new, CR 149): a `vega-lite` or `vega` fence renders, in every palette
  mode, as a chart figure holding the specification text, its kind and a collapsed Chart source
  section. Verification: test/core/render/chartRendering.test.ts, test/core/render/chartData.test.ts,
  test/page/chartCsp.test.ts.
- SwRS-MDOKFSTUDIO-DIAG-122 (new, CR 149): a relative chart data url (csv, tsv, json) is read
  through the include resource policy (workspace, Restricted Mode, symlinks, 5 MiB, 16 files,
  include budget) and handed to the page; a remote url or a refused file shows a message and loads
  nothing. Verification: test/core/render/chartRendering.test.ts, test/core/render/chartData.test.ts,
  test/page/modules/vegaChart.test.ts.
- SwRS-MDOKFSTUDIO-DIAG-123 (new, CR 149): the page draws each chart as one themed SVG picture,
  draws it again on a theme change only, and shows the reason in place of an invalid chart.
  Verification: test/page/modules/vegaChart.test.ts, test/page/modules/chartError.test.ts,
  test/page/chartCsp.test.ts.
- SwRS-MDOKFSTUDIO-DIAG-124 (new, CR 149): the chart runtime script is added only to a page with a
  chart and runs under the unchanged page policy (no unsafe-eval, connect-src none; expressions by
  vega-interpreter). Verification: test/session/diagReq.chart.requirements.test.ts,
  test/page/chartCsp.test.ts (headless Chromium, real policy, no violation),
  test/page/modules/vegaChart.test.ts (eval and new Function refused), test/security/package-contract.test.ts.
- SwRS-MDOKFSTUDIO-PALETTE-265 (new, CR 149): the Full palette mode lists the Vega-Lite chart and
  Vega chart actions in the palette and the slash menu (`/chart`, `/vega`) and no other mode does.
  Verification: test/core/palette/paletteActions.test.ts, test/page/modules/editActions.test.ts,
  test/page/modules/editPalette.test.ts, test/page/modules/slashMenu.test.ts,
  test/page/runtimeEditPalette.test.ts.
- SwRS-MDOKFSTUDIO-PALETTE-001, SwRS-MDOKFSTUDIO-PALETTE-010, SwRS-MDOKFSTUDIO-LIFE-169 and
  SwRS-MDOKFSTUDIO-LIFE-170 (CR 149): the palette modes are strict, gfm, myst and full. The unit
  assertions that listed the three modes (palette select, setting enum in package.json, the
  host message check, the registry order and modes) changed with it; their intent is unchanged.
  Verification: `just requirements-lint`, `just check`.

### The writing skill for Studio

- SwRS-MDOKFSTUDIO-CORE-073 (new, CR 150): the writing skill `skills/writing-for-markdown-okf-schema-studio/`
  holds only examples that the preview pipeline renders without a diagnostic or an unresolved
  directive, covers every syntax family it lists, and stays a short self-contained folder.
  `requirements/config.yml`: `skills` added to the `source_dirs` of the rendering-core scope, since
  the skill is the implementation (marker in `SKILL.md`). Verification:
  test/core/render/writingSkill.test.ts (4 tests, failing while the skill folder is absent),
  `just requirements-update`.

### Real-window scenarios leave edit mode off

- SwRS-MDOKFSTUDIO-BLOCK-004, SwRS-MDOKFSTUDIO-PALETTE-264 (CR 152): the paste-URL real-window
  scenario left the workspace in edit mode, so the next scenario (windowSwitchKeys) opened its
  preview in edit mode, never clicked the toggle and its arrow keys reached no page. The scenario
  now turns edit mode off again; test/build/integrationEditModeRestore.test.ts checks every
  top-level scenario that turns it on. No product behaviour changed; a known issue is recorded in
  BLOCK-004 (a preview that has just opened holds no keyboard focus in the test window).
  Verification: test/build/integrationEditModeRestore.test.ts, test/integration/windowSwitchKeys.test.ts.

### Files dropped from the Explorer become links

- SwRS-MDOKFSTUDIO-PALETTE-004 (new, CR 146): files dropped from the Explorer onto the preview in
  edit mode (no block editor open) mark the nearest insertion bar and are written as a new block with
  one relative reference each, `![name](path)` for an image and `[title](path)` otherwise (first
  heading of a Markdown file), in one undo step; files outside the workspace folders are skipped.
  Verification: test/core/mapping/dropReferences.test.ts, test/page/modules/dropFiles.test.ts,
  test/page/runtimeFileDrop.test.ts, test/session/dropFiles.requirements.test.ts,
  test/integration/dropFiles.test.ts, `just requirements-update`.

### MyST cards, tabs and version titles

- SwRS-MDOKFSTUDIO-MYST-100 (new, CR 148): a standalone `{card}` renders like a grid card, with its
  `:header:` / `:footer:` options and `^^^` / `+++` separators (header first), `:link:` and the safe
  names of `:class-card:` (also taken by `{grid-item-card}`). Verification:
  test/core/render/cardsTabs.test.ts, screenshot scenarios myst/v41 and myst/v42, test/integration/mystBlocksWindow.ts.
- SwRS-MDOKFSTUDIO-MYST-098 (new, CR 148): `{tab-set}` / `{tab-item}` render a tab bar with ARIA tab
  roles, one panel shown (the `:selected:` item, else the first), `:sync:` and `:sync-group:` kept as
  attributes, and every tab item a mapped block that edit mode edits on its own lines. The sanitizer
  is unchanged. Verification: test/core/render/cardsTabs.test.ts, test/integration/mystBlocksWindow.ts.
- SwRS-MDOKFSTUDIO-MYST-099 (new, CR 148): click, arrows, Home and End select a tab and move the
  focus, synced tabs follow, the page keeps the choices over a content patch. Verification:
  test/page/modules/tabs.test.ts, screenshot scenario myst/v43, test/integration/mystBlocksWindow.ts.
- SwRS-MDOKFSTUDIO-MYST-001 (CR 148): the version admonitions are titled "Added in version X",
  "Changed in version X" and "Deprecated since version X" without a trailing colon; the superseded
  SwRS-MDOKFSTUDIO-MYST-011 and SwRS-MDOKFSTUDIO-CORE-061 follow. The existing unit assertions
  changed with it (the three titles lost their colon).
  Verification: test/core/render/mystFeatures.test.ts, test/core/render/cardsTabs.test.ts,
  `just requirements-lint`.

## 2026-10-27

- SwRS-MDOKFSTUDIO-BLOCK-004 (CR 129): the keyboard block navigation also works while the page itself
  (body or content root) holds the focus, the page shows no focus ring, and a window or tab that
  comes back restores the block selection. Verification: `just requirements-lint`.
- SwRS-MDOKFSTUDIO-PALETTE-021 (CR 134): a paste into an open block editor keeps the page where the
  writer is: the scroll of the text editor to the edit the autosave applied does not move the page
  (until 750 ms after the edit settled); wording of the sticking line under the band corrected.
  Verification: test/session/toolbarReq.requirements.test.ts, real-window test
  test/integration/tallBlockScroll.test.ts, `just requirements-lint`.
- SwRS-MDOKFSTUDIO-MYST-097 (new, CR 135 T20): code fences and front matter are read by one shared
  primitive (`src/core/syntax/markdownSyntax.ts`): a fence opens at up to three spaces of indent and
  closes only with a matching fence followed by white space; front matter is a first-line `---`
  closed by `---` or `...`. Verification: test/core/syntax/markdownSyntax.test.ts.
- SwRS-MDOKFSTUDIO-REVIEW-003 (CR 140, new): in edit mode an opened comment is titled with its
  literal tag in code font, `<!-- -->` or `<!-- TODO -->`; SwRS-MDOKFSTUDIO-REVIEW-139 widened: a
  comment starting with `todo` in any case is a TODO comment. Verification:
  test/core/render/commentMarkers.test.ts, test/core/render/blockTagTitle.test.ts, real-window
  scenario test/integration/commentTitleWindow.ts.

- SwRS-MDOKFSTUDIO-CORE-071 (CR 141, new): README-style HTML (`div` and `p` with `align`, `br`, `img`
  with size, `a` around `img`, `picture` with colour-scheme sources that follow the preview theme,
  `details`, `kbd`, `sub`, `sup`) renders like on GitHub, Markdown after a blank line inside an HTML
  block is rendered, and in edit mode each HTML block is titled with its literal opening tag; no
  new sanitizer attribute. Verification: test/core/render/mystRawHtml.test.ts,
  test/core/preview/previewStyles.test.ts, real-window scenario test/integration/readmeHtmlWindow.ts.

- SwRS-MDOKFSTUDIO-CORE-072 (CR 142, new): a paragraph made only of `[TOC]` or `[[_TOC_]]` (any case),
  or a MyST `{contents}` directive (`:depth:`, `:local:`), renders the headings of the document as a nested list of links to heading ids (duplicate texts get
  `-1`, `-2`; includes are left out; the list is generated and never written to the file), and in
  edit mode the block is an admonition-like frame titled with the literal marker (`[TOC]`, `[[_TOC_]]` or the `{contents}` line). Verification:
  test/core/render/mystToc.test.ts, real-window scenario
  test/integration/tocWindow.ts.
- SwRS-MDOKFSTUDIO-PALETTE-003 (CR 142, new): the Table of contents palette action and the `/toc`
  slash entry insert a `[TOC]` line after the current line, in every mode. Verification:
  test/page/modules/tocAction.test.ts.
- SwRS-MDOKFSTUDIO-PALETTE-264 (new, CR 145): a plain-text http, https or mailto address pasted into
  the block text box becomes `[text](url)` over a selection, an autolink alone or an image for a
  picture address; Cmd/Ctrl+Shift+V, rich text, other schemes and code stay native. Verification:
  test/page/modules/pasteUrl.test.ts, test/page/runtimePaletteActions.test.ts,
  test/integration/pasteUrl.test.ts, `just requirements-lint`.

### MyST patches applied in memory, no postinstall

- SwRS-MDOKFSTUDIO-CORE-070 (CR 135): the three MyST source patches (including the single line
  split per parse) are applied in memory by an esbuild plugin and a Node load hook; the postinstall
  script is gone and nothing is written into node_modules. A package version or content other than
  the reviewed one fails loudly. Verification: test/build/mystSourcePatches.test.ts.

### Find and replace in the preview

- StRS-MDOKFSTUDIO-TOOLBAR-003 and SwRS-MDOKFSTUDIO-TOOLBAR-009 to -012 and -014 (CR 144): new. Cmd/Ctrl+F
  in the preview opens a find bar (the key is taken in the page before VS Code's webview find, and
  left to the text editor and to the fields of an open editor), the matches of the rendered text are
  painted with the CSS Custom Highlight API and walked with Enter, Shift+Enter and F3 (a match in a
  folded section unfolds it), match case, whole word and regular expression, and Replace / Replace
  all edit only the matched source spans through the new page request previewFindReplace (one
  undo step, groups of a regular expression expanded, matches that do not map one-to-one to the
  source skipped and counted, refused in a read-only preview or during an open edit).
  SwRS-MDOKFSTUDIO-CORE-043 is unchanged: the webview find widget stays enabled for the entry
  points that do not go through the page. Verification: unit tests under test/core/find,
  test/core/edits, test/core/protocol, test/page/modules and test/session, the real-window run
  test/integration/findInPreview.test.ts, `just requirements-lint`, real-window screenshots under
  the CR 144 reports.

### Fold and unfold sections in the preview

- StRS-MDOKFSTUDIO-TOOLBAR-002 and SwRS-MDOKFSTUDIO-TOOLBAR-003 to -006 and -008 (CR 143): new. The
  preview folds the sections under its headings: a chevron per heading, the section shortcut, the
  Fold button and the Fold All / Unfold All palette commands, the folds kept per document in the
  webview state (never in the file), unfolding by the browser find and by navigation, and no
  selection or edit of a block in a folded section. SwRS-MDOKFSTUDIO-TOOLBAR-001 and
  StRS-MDOKFSTUDIO-TOOLBAR-001 now list the Fold button (14 buttons, 6 in row 3). Verification:
  unit tests under test/core/state, test/page/modules, test/session and test/security, the Chromium
  check check_heading_fold in test/visual/capture_layout_checks.py, `just requirements-lint`, real-window
  screenshots under the CR 143 reports.

### Worker-thread render, abort and adaptive debounce

- SwRS-MDOKFSTUDIO-LIFE-004 (new, CR 135): in the VS Code host the MyST render runs in a worker
  thread; an aborted render terminates its worker at once, and a worker that cannot start leaves
  renders in-process. SwRS-MDOKFSTUDIO-LIFE-039: the wait after the last edit is 40 ms or twice the
  last render time (at most 1 s), and a running render that has run more than 1 s and twice the
  wall-clock time of the last render is aborted when a newer render is due. Verification: test/node-services/renderWorker.test.ts,
  test/node-services/build/buildQueue.test.ts, test/core/render/renderPipeline.test.ts,
  `just requirements-lint`.

### Lifecycle and typing nits

- SwRS-MDOKFSTUDIO-REVIEW-012: the watch of the comments file disposes its three subscriptions with
  the watcher when the preview shows another document or closes. SwRS-MDOKFSTUDIO-TOOLBAR-079: a
  rescan unobserves the links the replaced content detached. SwRS-MDOKFSTUDIO-MYST-081: the memory
  of closed warning banners keeps at most 200 documents. SwRS-MDOKFSTUDIO-LIFE-156: a boot element
  that is not a JSON object reads as an empty boot context (CR 135). Clipboard events of the paste
  modules are typed. Verification: unit tests named in the four requirements, `just requirements-lint`.

### One line split per parse of directives

- SwRS-MDOKFSTUDIO-CORE-070 (new, CR 135): the postinstall patch of markdown-it-myst splits the
  source into lines once per parse instead of once per directive fence; the tightness of each
  directive is unchanged and the parse of a 55k-line document is about 5 times faster.
  Verification: test/build/mystSourcePatches.test.ts, `just requirements-lint`.

### The Edit button is greyed with the reason in a read-only preview

- SwRS-MDOKFSTUDIO-TRUST-001: a read-only preview (untrusted workspace, or a file outside every
  workspace folder) keeps the Edit button, greyed (`aria-disabled`), with the reason as tooltip,
  instead of hiding it; the toolbar always holds 13 buttons. CR 126. StRS-MDOKFSTUDIO-TOOLBAR-001,
  SwRS-MDOKFSTUDIO-BLOCK-001 and SwRS-MDOKFSTUDIO-LIFE-170 reworded. Unit, integration and visual
  checks changed with it.

### Table handle drop zone

- SwRS-MDOKFSTUDIO-TABLE-002 and SwRS-MDOKFSTUDIO-TABLE-007: while a row or column handle is held, the
  whole table and the strip of the handles are a drop zone; the marker shows on the nearest gap, follows
  the pointer and goes when it leaves the zone (CR 128). Unit tests and the real-window suite
  `test/integration/tableMoves.ts` cover it. Verification: `just requirements-lint`.

### Block actions follow the keyboard selection

- SwRS-MDOKFSTUDIO-BLOCK-109: the plus and the up and down arrows show on one block, the one that
  moved last (the keyboard selection or the hovered block); a pointer move takes them back and
  removes the selection outline. A page unit test, a style test and a real-window test (cream and
  dark) cover it, CR 130.

### Code blocks: Dark+ highlighting, dark background, line numbers

- SwRS-MDOKFSTUDIO-CODE-039 (new): blocks of two lines or more are numbered by the setting
  `preview.codeBlocks.lineNumbers` (on by default); the numbers are generated content, never copied;
  a MyST `:linenos:` or `:lineno-start:` block is numbered whatever the setting says.
- SwRS-MDOKFSTUDIO-CODE-040 (new): code blocks are drawn on the Dark+ background with the Dark+ token
  colours in every preview theme, by the setting `preview.codeBlocks.darkBackground` (on by default);
  off keeps the theme background with the Light+ colours.
- SwRS-MDOKFSTUDIO-CODE-001, CODE-005, CODE-007 and CORE-028: highlight.js is replaced by Shiki (VS Code
  TextMate grammars, JavaScript regular expression engine, no WebAssembly, colour classes instead of
  inline styles); every block of two lines or more is wrapped into lines; the YAML link-colour override
  is removed because YAML has its own token colours; comments are no longer italic (as in Dark+).
  Unit tests and the cream, white and dark visual scenarios (code-blocks v19 to v23) cover it. CR 131.

### Preview next to an editor no longer stuck at the top

- SwRS-MDOKFSTUDIO-LIFE-119: new row in "Layout changes re-apply the stored anchor". A layout
  pass handles a pending user scroll before it re-applies the anchor. A webview placed next to a
  text editor reports a visual viewport resize ahead of each scroll; the layout pass then ran
  first and scrolled back to the old anchor, so the preview could not leave the top.

## 2026-10-26

- SwRS-MDOKFSTUDIO-FMSCHEMA-005: the key column of the frontmatter properties table keeps each key
  on one line, takes the width of the longest key up to 40% of the table and cuts a longer key with
  an ellipsis (CR 109). Verification: `just requirements-lint`.
- SwRS-MDOKFSTUDIO-FMSCHEMA-005 (CR 109, round 2): the key column also keeps its width next to a long
  description and a code block in the values, and the Names label never breaks inside the word.
  Verification: `just requirements-lint`.
- SwRS-MDOKFSTUDIO-PALETTE-021 (CR 123): the block edit toolbar never covers the first lines of the
  editor or the panels in it: the frame reserves the distance the sticky palette rides down in a
  narrow pane, the page scroll that keeps the text in place stops at the host's top, and a tall block
  opened in its middle scrolls the first line seen under the sticky band below the stuck bar.
  Verification: visual scenarios palette-slash/v27-palette-clears-content-cream-1100 and
  palette-slash/v28-palette-clears-text-rule-cream-900, `just requirements-lint`.
- SwRS-MDOKFSTUDIO-PALETTE-021 (CR 123, rework): a block taller than the viewport keeps the clicked
  text in place and its bar sticks at the top of the pane (under the sticky band when the floating
  toolbar overlaps only the bar's empty end), covering the first lines; no reserve and no opening
  scroll-up for it; the caret at the end of a large paste is brought into view whether the bar is
  stuck or not. Verification: real-window test test/integration/tallBlockScroll.test.ts, visual
  scenario palette-slash/v27-palette-clears-content-cream-1100, `just requirements-lint`.

### Unclosed directives render as raw text

- SwRS-MDOKFSTUDIO-MYST-096 (new): a directive or fence the parser cannot build (an unclosed or
  empty `{list-table}` or `:::{table}`) shows its own lines as a code block and the rest of the
  document renders, instead of the render failing. Unit tests and the cream and dark visual
  scenarios cover it.

### Edit bar tooltips and rule hit area

- Added `SwRS-MDOKFSTUDIO-PALETTE-002` (every edit bar button carries the slide-in tooltip; the rule button
  is drawn as three dashes) and `SwRS-MDOKFSTUDIO-BLOCK-002` (a horizontal rule has a 25 px hit area), CR 112.

### Table cells keep a usable width in edit mode

- SwRS-MDOKFSTUDIO-TABLE-006: in edit mode every table cell is at least 8em wide (an empty new
  column stays clickable) and the cell being edited at least 300 px wide; the reading view is
  unchanged. A style unit test and the visual cell-editor check cover it. Round 2: a real-window
  test (cream preview on a dark VS Code theme) adds a column with the toolbar, saves it, opens its
  empty header and measures the empty column (8em) and the edited cell (300 px, editor inside).

### Table bar inserts before and after, and works on a list-table

- SwRS-MDOKFSTUDIO-TABLE-003, -004 and -005 (new): Row above, Col left, and the row and column
  buttons on a plain `{list-table}`. SwRS-MDOKFSTUDIO-TABLE-055: a row or column button now saves
  the table and has the page render it again before the editor reopens in the new position; it no
  longer leaves the editor over a cell that shows another cell's text (Col + wiped the title of the
  selected column). SwRS-MDOKFSTUDIO-TABLE-048 lists seven buttons; SwRS-MDOKFSTUDIO-TABLE-001
  keeps the raw editor for a list-table that is not plain.

### Table column handles, row moves with a cell editor open

- SwRS-MDOKFSTUDIO-TABLE-007 (new, derived from StRS-MDOKFSTUDIO-TABLE-002, which now covers
  columns): a handle above each column of a pipe table or a `{list-table}` moves the column in
  every row, by drag or Alt+Left and Alt+Right.
- SwRS-MDOKFSTUDIO-TABLE-002: a row handle now moves its row while a cell editor of the same table
  is open (the known issue "a move needs every editor closed" is removed); the real-window suite
  drags with the mouse.
- SwRS-MDOKFSTUDIO-TABLE-001: a click on a cell of a table the cell editor cannot read (a
  `{list-table}`) opens the raw editor after the hidden table, in view. Before, the frame stayed
  inside the hidden table and the table seemed to vanish. The webview regression and the
  real-window round trip fail with the old code.

### Enter in the image alt text validates it

- SwRS-MDOKFSTUDIO-BLOCK-069: Enter in the alt text of a Markdown image (selected after a paste or
  a pick, or typed in) keeps the alt text and moves the caret just after the image instead of
  replacing the selection by a line break. Runtime and unit tests, and the visual scenarios
  palette-slash/v22 to v24 (cream and dark), fail on the previous code.

### Edit mode follows VS Code undo, redo, select-all and delete-line keys

- SwRS-MDOKFSTUDIO-BLOCK-003 (new): in a block or table-cell text box, undo, redo, select all and
  delete line are contributed VS Code key bindings on the `markdownOkfSchemaStudio.previewEditing`
  context, so a rebinding applies. SwRS-MDOKFSTUDIO-BLOCK-069: its undo, redo and select-all rows now
  distinguish the block and cell text boxes from the frontmatter fields.

### Keyboard-only block editing

- SwRS-MDOKFSTUDIO-BLOCK-004 (new): in edit mode, plain Up and Down select and move a one-block
  selection, Enter opens the selected block, and Escape or Cmd/Ctrl+Enter leave the edited block
  selected. Unit tests and the cream and dark visual scenarios cover it.

### Bold dollar prices preserve emphasis

- SwRS-MDOKFSTUDIO-MYST-024: permissive MyST dollarmath no longer consumes the `**` markers
  around dollar prices; the exact four bold prices remain text inside strong spans, while valid
  `$x^2$` and `$a + b$` spans still typeset. Unit and light/dark visual contracts cover the fix.

### Save pins precede status layout changes

- SwRS-MDOKFSTUDIO-BLOCK-228: final block and table saves capture the viewport pin before
  changing the saving status. The strengthened runtime regression fails with the old ordering
  and passes with the new ordering. Save-position and alert-dropdown scenarios are registered
  for real-window stress validation without changing their assertions or timeouts.

### Shared requirements guidance

- Replaced the project-specific requirements guide with the generic guide shipped by
  okf-schema, and synchronized the retained baseline copy. Project paths, scopes, commands
  and coverage policy are resolved from configuration and governing project instructions.
  Repeated IDs are allowed beside distinct tests in one file; restored the LIFE-119 marker
  beside the pending layout-induced scroll regression test. The installed-guide regression
  test and byte-for-byte comparison with both Studio copies pass.

### Layout-induced scrolling preserves the reading anchor

- SwRS-MDOKFSTUDIO-LIFE-119: a pending scroll updates the reading anchor only when block
  geometry is unchanged. Closing a comment above the reader no longer treats the browser's
  layout-induced scroll as a new reading position. Both scroll-order unit tests and all six
  comment reading-position visual scenarios pass.

### Palette selector and toolbar tooltips

- SwRS-MDOKFSTUDIO-THEME-025: forced palettes now override dropdown colours, including the
  edition palette's mode selector on a dark host.
- SwRS-MDOKFSTUDIO-TOOLBAR-001: disabled controls dim only their icons, keeping tooltips opaque;
  hover and keyboard focus keep long labels aligned with their button. Focused style tests pass.

### Auto width no longer pulls the scroll back on tables with row handles

- SwRS-MDOKFSTUDIO-LAYOUT-023: new scenario "Table with row handles in edit mode". A wide table
  with row handles is capped at the pane minus two 34 px handle gutters, and the measurement lifts
  the !important row-handle cap. Before, the table flipped between broken out and shifted at every
  frame for some pane widths, and each re-measure pulled the scroll back to the anchor.

### Real-window typing scenario follows the block-open behaviour

- SwRS-MDOKFSTUDIO-BLOCK-041: the verification note names the real-window scenario
  scenarioTypingUndoGrouping, which now expects the clicked heading's editor to open after the
  paragraph save and closes it with Escape before the undo. No behaviour change.

### Test and marker quality

- No requirement text changes. SwRS-MDOKFSTUDIO-DIAG-009 gains page tests of the Mermaid entry point
  (element ids never repeat, passes run one at a time, a late drawing never replaces the current
  one, a failed drawing shows one error); SwRS-MDOKFSTUDIO-DIAG-024 gains a visual scenario for a
  bundled theme and an OpenIconic sprite. The superseded SwRS DIAG-012, 013, 014, 031 and 116 keep
  no marker (their behaviour is these two requirements).
- Markers narrowed from the whole style module to the CSS section that implements them:
  SwRS-MDOKFSTUDIO-LAYOUT-007 and SwRS-MDOKFSTUDIO-THEME-025.
- Companion marker files (`*.markers.ts`) name their host file and are checked by
  `just check-markers`.

### Toolbar and sticky band fixes

- SwRS-MDOKFSTUDIO-TOOLBAR-018: the sticky band follows the headings of the running text only; a
  heading without height is no longer a parent line, and headings inside an admonition or the
  properties table (which the table of contents leaves out) never enter the band. The scenario
  "Every heading level" uses a normal section; two scenarios are added or reworded; the Known issue
  line is removed. StRS-MDOKFSTUDIO-TOOLBAR-004 and -006 lose their Known issue line about the
  mismatch with the table of contents.
- SwRS-MDOKFSTUDIO-TOOLBAR-040: the accessible name of a twisty is Fold followed by the heading while
  the subtree is shown and Unfold while it is folded; both Known issue lines are removed.
- SwRS-MDOKFSTUDIO-TOOLBAR-128 (and StRS-MDOKFSTUDIO-TOOLBAR-013): the editor-selection mark goes to
  the block that contains the cursor line (innermost when blocks nest, nearest edge between blocks);
  the Known issue line is removed.
- The toolbar over the scrolled text (StRS-MDOKFSTUDIO-TOOLBAR-001): unchanged; its Known issue line
  stays.

### Link navigation and history fixes

- SwRS-MDOKFSTUDIO-TOOLBAR-059: Back or Next within the same document scrolls the preview to the stored
  line even when the preview does not follow the editor (the sourceScroll of a history move carries
  reveal). The Known issue line is removed.
- SwRS-MDOKFSTUDIO-TOOLBAR-054: a Back or Next whose document cannot be opened leaves the history
  position and the list as they were. The Known issue line is removed.
- SwRS-MDOKFSTUDIO-TOOLBAR-085 (and StRS-MDOKFSTUDIO-TOOLBAR-011): a link to a missing or blocked target
  keeps its text and colour and is followed by a warning icon with the reason as its tooltip and as the
  description of the link; a missing file reads "File not found: {path}". The Known issue line is
  removed from both. The scenario "shown only in the tooltip" is replaced by the icon scenario.
- SwRS-MDOKFSTUDIO-TOOLBAR-079: the links in view are asked again when the preview regains focus or
  becomes visible, so a file created or deleted meanwhile is reflected. The Known issue line is
  narrowed to the preview that stays focused.
- SwRS-MDOKFSTUDIO-TOOLBAR-090: a link path is decoded once; a file name with a literal percent
  (100%25.md) is reachable and an escaped percent is not decoded twice. The scenario "Decoding at most
  four times" becomes "Decoding once"; the Known issue line is removed.
- SwRS-MDOKFSTUDIO-TOOLBAR-117: the page refuses an escape left after four rounds whatever its digits
  (same class as the host). The Known issue line is removed.

### Small preview lifecycle fixes

- SwRS-MDOKFSTUDIO-LIFE-010: Open Preview to Side from a Studio Open With tab previews that tab's
  file; a custom editor of another type is still refused. The Known issue line is removed.
- SwRS-MDOKFSTUDIO-CORE-001 (and the archived CORE-027): a failed engine load is not cached, so the
  first render after a failed warm-up loads the engine again; the Known issue line is removed.
- SwRS-MDOKFSTUDIO-LIFE-097: the setting doubleClickToSwitchToEditor is removed, a click keeps
  revealing the source line and a double click has no behaviour of its own. Title, description,
  scenarios and verification change (two settings instead of three); the Known issue line is
  removed. SwRS-MDOKFSTUDIO-LIFE-048, -071, -108, -156 and StRS-MDOKFSTUDIO-LIFE-010 drop the
  setting. SwRS-MDOKFSTUDIO-LIFE-112 (archived) described the removed behaviour and stays as is.
- SwRS-MDOKFSTUDIO-LIFE-094: unchanged. Its Known issue stays: VS Code does not say where a change
  of the active document comes from, and the host knows only the cursor line, so an edit of another
  tool cannot be told from typing without glowing while the writer types.

### Table editor polish

- SwRS-MDOKFSTUDIO-TABLE-055: a column button now edits only the lines it concerns (padding,
  indentation and outer pipes of every line are kept; a new cell takes the style of its neighbour); a
  panel, popover or slash menu belongs to the cell it was opened in and closes when the editor moves to
  another cell or a row or column button is pressed. Two scenarios state both; both Known issue lines
  are removed.
- SwRS-MDOKFSTUDIO-TABLE-102: an unescaped pipe inside a code span splits a cell, as the preview does
  (GFM); a row that then has too many cells is not a pipe table of the editor. The title, the
  description and the code-span scenarios change; the Known issue line is removed here and from
  StRS-MDOKFSTUDIO-TABLE-011.
- SwRS-MDOKFSTUDIO-TABLE-091: a pipe typed inside a code span is written escaped like any other.
- SwRS-MDOKFSTUDIO-TABLE-048: one rule per group (none between Col + and Col −) and the rule of the
  cell formatting group wraps with the group; both Known issue lines are removed.

### One colour grammar for tables and colour spans

- SwRS-MDOKFSTUDIO-GFM-034: colour spans and raw HTML table styles share one grammar (a closed list
  of colour names, the keywords currentcolor, inherit, initial and unset, hex, rgb/rgba and hsl/hsla in
  comma or space form); a colour span inside a raw table keeps its colour; a
  removed span style records removed-unsafe-style. The behaviour of GFM-031 and TRUST-036 is aligned.
  Gradient stops in table styles narrow from any lowercase word ([a-z]{1,32}) to the closed list plus
  the keywords. No Known issue line described this difference.

### Small block editing and palette fixes

- SwRS-MDOKFSTUDIO-BLOCK-130: AltGr with an up or down arrow in the text box is no move chord; a
  boundary row states it and the Known issue line is removed.
- SwRS-MDOKFSTUDIO-BLOCK-127: the host also refuses a paste after the closing fence line of an
  include directive (a new refusal scenario), so the refusal no longer depends on the page; the Known
  issue line is removed.
- SwRS-MDOKFSTUDIO-PALETTE-183: exactly 20 bibliography files are a complete list and are not marked
  truncated; a boundary row states it and the Known issue line is removed.

### A refused field value no longer stays open next to a block editor

- SwRS-MDOKFSTUDIO-BLOCK-041: a click on a block or a plus insert point while a field editor holds a
  value now waits for the answer to the field's save; a saved value opens the block editor, a refused one
  is cancelled (the field shows its saved value) and the block editor opens. A new table row and a
  boundary scenario state it; the second Known issue line is removed here and from the superseded
  FMEDIT-002 and FMEDIT-073, and the first one is narrowed to clicks on another field or the background.

### One read-only reason names the real cause

- SwRS-MDOKFSTUDIO-TRUST-005: every refusal of a read-only preview (edits, comments, threads, block
  moves and clipboard, rename, palette requests) and the tooltip of a disabled checkbox now give the
  one read-only reason: the trust text for an untrusted workspace, the missing-folder text for a file
  outside every workspace folder. The three Known issue lines are removed; the boot context carries the
  reason for the tooltip. Aligned in TRUST-006, -065, -090, FMEDIT-051, MYST-042, PALETTE-148, -183,
  -192, -196, GFM-021 and -026. StRS TRUST-001: the Known issue line about the trust sentence is removed.
- SwRS-MDOKFSTUDIO-TRUST-001: the first load of a read-only page builds its properties table without
  edit cells; the Known issue line is removed and the verification note names the test.

### A refused checkbox toggle is visible and always answered

- SwRS-MDOKFSTUDIO-GFM-021: the reason of a refused toggle now also shows in a short status note next to
  the box; a toggle in a preview of a file outside every workspace folder names the missing folder. The
  Known issue line is removed here and from the superseded GFM-024 and GFM-026.
- SwRS-MDOKFSTUDIO-GFM-027: a toggle message the validator rejects is answered with a refusal, so the box
  no longer stays busy; the Known issue line is removed.
- SwRS-MDOKFSTUDIO-TRUST-005: the checkbox row of the table gives the two read-only reasons; the Known
  issue narrows to the other request types and the tooltip of a disabled checkbox.

### A failed preference write warns the reader

- SwRS-MDOKFSTUDIO-LIFE-169: when the workspace storage rejects the write of the theme mode or a view
  preference, the reader now gets one short warning (the choice still holds for the session); the Known
  issue line is removed here, in StRS TOOLBAR-001 and in the superseded LAYOUT-021, and the deprecated THEME-055 scenario and note are aligned, and the verification
  note names the new test.

## 2026-10-25

### Comments button hides the thread chips too

- SwRS-MDOKFSTUDIO-REVIEW-152: the toolbar Comments button now hides the inline thread chips together
  with the gray chips (TODO chips stay), like the preview.showComments setting. The scenario states
  it and the Known issue line is removed.

### Empty YAML schema reported as empty

- SwRS-MDOKFSTUDIO-FMSCHEMA-023: an empty or comment-only YAML schema file no longer makes the
  analysis throw; the type stays without schema and one informational row reads "schema file '{name}' is empty" (okf-schema wording). The Known issue
  line is removed (also from the superseded FMSCHEMA-025 and from StRS FMSCHEMA-006 and -008) and
  a boundary scenario states the behaviour.

### Doc and download roles without a label show their target

- SwRS-MDOKFSTUDIO-MYST-017: a `{doc}` or `{download}` role written without a label now shows the
  written target as link text (the file name for a download) instead of an empty link; the Known
  issue line about the empty link is removed and the boundary scenario states the new behaviour.

### Dollar amounts stay text, as in Sphinx

- SwRS-MDOKFSTUDIO-MYST-024: the dollar-amounts scenario now states Sphinx's dollarmath rule (an
  opening `$` is not followed by whitespace, a closing `$` neither follows whitespace nor precedes
  a digit): `$5 and $6` stays text and only a real `$x$` span is typeset. The Known issue is
  replaced by two Known issue lines (a price followed by a real span in the
  same paragraph loses the maths; `*a $5 and* $6` shows literal asterisks); the two visual scenarios `myst/v35` and `myst/v36` assert the new behaviour.

### Message sender check accepts the webview host frames

- SwRS-MDOKFSTUDIO-TRUST-059: in a real VS Code webview the host message comes from a frame that is
  neither the parent nor the page's window but has the page's own origin; the page now also accepts a
  same-origin sender other than its opener. Confirmed with a real-window run.

### Table row handle reorders the body rows of a table

- StRS-MDOKFSTUDIO-TABLE-002 and SwRS-MDOKFSTUDIO-TABLE-002 (new): in edit mode each body row of a
  pipe table or `{list-table}` shows the list editor's handle just left of the table, centred on its row;
  dragging it, or Alt+Up and Alt+Down on it, moves the row as one edit of the table text. A
  list-table row moves as a whole item and `:header-rows:` stay fixed. Out of scope and stated as
  refusals: captioned and HTML tables, included tables, the header rows, and any move while an
  editor is open. Verified by unit tests (table model, list-table source, page runtime) and fifteen
  visual scenarios (table-editing v06 to v20); no real VS Code window drag was run.

### Page security hardening: sanitizer allow-list, message sender check, no stylesheet link

- SwRS-MDOKFSTUDIO-TRUST-036: the sanitizer keeps only the elements and attributes of the supported
  rendering (allow-list); others are removed with the diagnostics blocked-element and
  blocked-attribute. Scenario replaced, Known issue line removed.
- SwRS-MDOKFSTUDIO-TRUST-042: a linked stylesheet is removed from the page (the diagnostic that it is
  ignored stays); Known issue line removed.
- SwRS-MDOKFSTUDIO-TRUST-059: the page hands a window message to the host message filter only from
  its parent frame, its own window or an event without a sender; Known issue line removed. The
  sender check cannot be proven without a real webview: covered by a unit test; it still needs one real-window run.

### Trust granted: an open Restricted Mode preview becomes writable

- SwRS-MDOKFSTUDIO-TRUST-001: on a trust grant, an open preview that was read-only only because of
  Restricted Mode moves to a trusted session on the same panel (editing, checkboxes, palette,
  workspace resource and navigation roots), renders once and keeps its reading state. Scenario and
  verification note changed; removed the Known issue line about the preview staying read-only
  (it also covers the former SwRS-MDOKFSTUDIO-LIFE-155). Host-level test only; no real-window run.

### Returning to a document restores its reading state

- SwRS-MDOKFSTUDIO-LIFE-125: switching A, B, back to A restores the focused block, selection, open
  sections and Description state of A (scenario changed, verification notes updated). Removed the two
  Known issue lines and the one of StRS-MDOKFSTUDIO-LIFE-014. SwRS-MDOKFSTUDIO-LIFE-026: its Known
  issue now states only the remaining case (a replaced session starts with an empty map).

### A refused block open keeps its reason and a way out; a refused key move says why

- SwRS-MDOKFSTUDIO-BLOCK-216: the status line is in the editor frame from the start ("Loading
  Markdown source..."), then holds the refusal reason; the frame of a refused open has a Close
  button and closes on Escape, Close, Refresh or a click on another block. Added a scenario,
  removed the Known issue line. The stale-open reason (out of date render) is now shown.
- SwRS-MDOKFSTUDIO-BLOCK-033, TABLE-034, TRUST-065: removed the Known issue lines about the hidden
  loading text and the stuck cell editor; the table cell region has the same exits.
- SwRS-MDOKFSTUDIO-BLOCK-130, BLOCK-156: a move refused after a key press shows its reason next to
  the bar under the moved block or selection. Removed the Known issue lines.
- StRS-MDOKFSTUDIO-BLOCK-025: removed the Known issue line about the empty frame.

### A link inside a paragraph is followed and opens no editor

- SwRS-MDOKFSTUDIO-BLOCK-014: in edit mode a click, Enter or Space on a link inside a paragraph
  follows the link only; the text outside the link still opens the editor. Added a row, removed
  the two Known issue lines.
- SwRS-MDOKFSTUDIO-BLOCK-017: hovering such a link no longer outlines the paragraph. Added a row,
  removed the Known issue line.

### A click on another block opens it once the save lands; no second final save

- SwRS-MDOKFSTUDIO-BLOCK-041: a click on another block while the open editor holds changed text saves
  the first editor and opens the clicked block when that render arrives, without a second click.
  Removed the Known issue line.
- SwRS-MDOKFSTUDIO-BLOCK-047: Done, Ctrl+Enter and the blur post no second final save while the first
  is in flight. Added a scenario, removed the Known issue line.

### A request of an older render is answered, not dropped

- SwRS-MDOKFSTUDIO-TRUST-065, TRUST-090, BLOCK-216: the render gate answers a request that names an older
  render with the out-of-date reason (block move, block copy, cut and paste, thread, list, picker and
  paste requests, block open, checkbox toggle), so the page clears its pending state and shows it.
  Removed the Known issue lines of TRUST-065 and TRUST-090 and the one of BLOCK-216 about the unanswered open; the open answer clears the pending state, its reason stays hidden (Known issue kept). History, view preference and palette mode messages are no
  requests and stay unanswered.

### Every label with an anchor icon can be renamed

- SwRS-MDOKFSTUDIO-MYST-038: one label name pattern for the icon, the field and the host, so a
  label starting with `_`, `.` or `-` opens the rename field; the invalid-name message no longer
  asks for a leading letter or digit. Added two scenarios (symbol labels, stale render), removed the
  Known issue line.
- SwRS-MDOKFSTUDIO-PALETTE-178: a label starting with a symbol is now listed as a target.
- SwRS-MDOKFSTUDIO-MYST-041, MYST-051: message text and name rule follow; a stale rename is answered.
- SwRS-MDOKFSTUDIO-TRUST-065: a rename from a stale render is answered with the stale-line refusal.
- SwRS-MDOKFSTUDIO-MYST-094 (superseded): removed its Known issue line.

### Block edits and insertions keep CRLF and lone-CR line endings

- SwRS-MDOKFSTUDIO-BLOCK-234: the line breaks inside an edited multi-line block are written with
  the one line ending the block already uses (the text box returns LF). Added a scenario (a block of one
  line takes the document's ending), removed the Known issue line.
- SwRS-MDOKFSTUDIO-BLOCK-094: the insertion planner counts lines by LF, CR LF and CR and inserts
  with CR in a lone-CR document. Added a scenario, removed the Known issue line.

### A soft shadow under the sticky heading band

- SwRS-MDOKFSTUDIO-TOOLBAR-002 (new): the sticky heading band casts a soft theme-coloured shadow
  while text scrolls under it, none at the top. Added three visual scenarios (light, dark, cream).

### The copy button says Copied only when the text was copied

- SwRS-MDOKFSTUDIO-CODE-019, CODE-026: the host now answers every copy request (`previewCopyTextResult`,
  ok or a reason); the button shows Copied only on success and the reason otherwise. The size
  limit is answered ("Too large to copy.") instead of dropped. Removed the Known issue line.
- SwRS-MDOKFSTUDIO-TRUST-065: a copy request moves from the render gate to the document gate, so
  typing since the render no longer drops it. Removed the Known issue line.
- SwRS-MDOKFSTUDIO-CODE-020: Copied is shown when the host confirms, not at the click.
- SwRS-MDOKFSTUDIO-CODE-027 (superseded): removed its Known issue line.

### The code-block copy button is reachable with the keyboard

- SwRS-MDOKFSTUDIO-CODE-017: each copyable code block is now a tab stop; focusing it shows the
  Copy code button, Tab moves to the button, Enter or Space copies. Removed the Known issue line,
  added keyboard and not-a-tab-stop scenarios and a light and a dark focus scenario.
- StRS-MDOKFSTUDIO-CODE-004: said the button also appears on keyboard focus.

### A table inserted with the caret in a table goes after it

- SwRS-MDOKFSTUDIO-TABLE-106, TABLE-115, TABLE-117: Table, Table with caption and HTML table now
  insert the new table after the table that holds the caret (pipe, `{list-table}` or HTML) instead
  of splitting it. Removed the three Known issue lines and added scenarios.
- StRS-MDOKFSTUDIO-TABLE-012: stated that an inserted table never splits the table at the caret.

### A line break pasted into a table cell becomes a space

- SwRS-MDOKFSTUDIO-TABLE-091: a line break pasted into the cell text box is now replaced by a
  space, so the source row stays one line. Removed the Known issue line.
- SwRS-MDOKFSTUDIO-TABLE-070: removed the refusal and nothing-recognised scenarios (both
  unreachable now; the dead refusal branch is gone from the button) and the two Known issue lines;
  added a scenario for a pasted line break.
- StRS-MDOKFSTUDIO-TABLE-012: removed the Known issue about a pasted line break and said that
  pasted text cannot split the row.

### Dollar amounts in the preview are specified as they render

- SwRS-MDOKFSTUDIO-MYST-024: added a boundary scenario and a Known issue line: the preview typesets
  the text between two dollar amounts (`$5 and $6`) as inline maths, unlike Sphinx. Added a visual
  scenario pair (light and dark) with a real `$x$` span as control.

### A pasted image removes the leftovers of an interrupted save

- SwRS-MDOKFSTUDIO-PALETTE-196: the next paste into a folder now deletes hidden `.partial` files of
  the extension's exact naming that are older than 10 minutes (left by a save cut off before its
  rename); newer files and every file of another form are kept. Added a scenario.

### A pasted image that loses a file-name race takes the next name

- SwRS-MDOKFSTUDIO-PALETTE-196: when another program creates a file under the chosen name
  between the name choice and the rename, the paste now keeps that file and saves the image under
  the next free name (up to 5 attempts) instead of refusing with the raw "file exists" error.

### An include with no path keeps the document rendering

- SwRS-MDOKFSTUDIO-CORE-012: an `{include}` with an empty argument now leaves the include
  placeholder with a warning on its line, and the rest of the document renders, like the other
  incomplete forms. Changed the refusal table row and removed the Known issue line (also from the
  superseded SwRS-MDOKFSTUDIO-CORE-014).

### Watcher ignore list read below the root

- SwRS-MDOKFSTUDIO-LIFE-044: the ignored build and tool folders (tmp, out, dist...) are now matched
  against the path below the preview's root, so a workspace stored under such a folder refreshes on
  included-file, image, sibling-file and conf.py changes. Changed the refusal table and removed the
  Known issue line.

### Palette requests keep working while the block editor is open

- SwRS-MDOKFSTUDIO-TRUST-065: Reference, Citation, Document link, Image and the Browse of the
  figure form are now answered while the block editor is open on the shown render, although its
  own saves moved the document revision; without an open editor the out-of-date answer stays.
  Added a row to the "older revision accepted" table and removed the Known issue line. Removed
  the matching Known issue lines from SwRS-MDOKFSTUDIO-PALETTE-109, -140, -148 and -150.

### Restricted Mode support declared

- SwRS-MDOKFSTUDIO-TRUST-001: the manifest now declares `capabilities.untrustedWorkspaces`
  (limited, with the PlantUML engine settings as restricted configurations); the boundary scenario
  and the unit test changed from "no capabilities entry" to that declaration. Removed the
  Known issue lines about a packaged VSIX being disabled in Restricted Mode from
  StRS-MDOKFSTUDIO-TRUST-001, SwRS-MDOKFSTUDIO-TRUST-001, -007 and -011.

### Site Requirements page

- Added SwRS-MDOKFSTUDIO-CORE-069: the Pages site build writes a Requirements page with the
  chain diagram from use case to test and the figures of the okfreq report (active requirements
  only), and degrades to a "not generated" text when the report is missing. Filed in
  `rendering-core`, the closest scope, deriving from StRS-MDOKFSTUDIO-TRUST-014 (maintainer
  builds), because the lowest free `trust-security` number is a retired id.
- Marked at `test/site/requirementsPage.test.ts` (`@tests_req`) and, because the code lives in
  `test/site/`, outside the configured `source_dirs`, at the companion
  `src/core/render/requirementsPage.markers.ts` (`@implements_req`).

### Complete baseline

- Completed the baseline for all 16 scopes: **76 StRS (one per use case) and 364 SwRS (one per
  observable behaviour)**, each with named scenarios (`nominal`, `refusal`, `boundary`), a table
  for equivalent cases, its Known issues as the code behaves, and verification notes that name the
  test of each scenario. 13 cross-cutting rules are written once and cited with `depends_on`:
  the page message envelope, gates, read-only refusal, answer correlation, host message
  acceptance, read-only affordances, edit exclusivity, source edit outcome, palette popovers
  (two) and the view choice store and start. Each palette action and each page and host
  message type has its own SwRS. The guideline "Levels" states these rules.
- Markers: 813 `@implements_req` and 1072 `@tests_req` links (one per requirement per file) in
  `src/`, `sphinx/` and `test/`; stakeholder-validation markers on 69 StRS; the marker companions
  of `editPalette.ts`, `editActions.test.ts` and `okfFrontmatter.test.ts` are folded into their
  hosts. Every SwRS has a test marker and every SwRS that is not declarative has a source marker (3
  declarative SwRS are exempt).
- Retired requirements: 508 are `superseded` by the requirement that now holds their behaviour
  and 8 non-observable ones are `archived`; all are exempt from markers and kept for their ids.
  The 1138 ids below were allocated while the baseline was being written, never published, and
  have no file. **They must never be allocated again** (`okfreq new` takes the lowest free number,
  so create requirements only in a change that deletes none):
  - StRS-MDOKFSTUDIO-BLOCK: 002, 004–005, 007, 009–010, 012–013, 015, 017–024
  - StRS-MDOKFSTUDIO-LIFE: 002, 004, 006, 008–009, 011–013, 015–018, 020, 022–023
  - StRS-MDOKFSTUDIO-PALETTE: 003–004, 006, 008–012, 014, 016–017, 019–027
  - StRS-MDOKFSTUDIO-REVIEW: 002, 004–007, 009–011, 013–014, 016, 018
  - StRS-MDOKFSTUDIO-TABLE: 002–005, 007, 009–010, 013–015
  - StRS-MDOKFSTUDIO-THEME: 001, 003, 005–010, 012–013
  - StRS-MDOKFSTUDIO-TOOLBAR: 002–003, 005, 007–008, 010, 012, 014
  - StRS-MDOKFSTUDIO-TRUST: 002–003, 005, 007–008, 010–011, 013, 015
  - SwRS-MDOKFSTUDIO-BLOCK: 002–011, 013, 015–016, 018–020, 022, 024–025, 027–028, 030–032, 034–040, 043–046, 048–052, 054–057, 059–060, 062–068, 070–076, 078, 080–086, 088–093, 095–101, 103–108, 110–116, 118–123, 125–126, 128, 131–138, 141–147, 149–155, 157–165, 167–168, 170–173, 175–190, 192, 194–204, 206–215, 217–226, 229–231, 246–248, 251, 253
  - SwRS-MDOKFSTUDIO-LIFE: 002, 004–009, 011–017, 019–023, 025, 027–031, 033–037, 040–043, 045–047, 050–054, 056–058, 060–061, 063–068, 070, 072–073, 075–080, 083–088, 092, 095–096, 098–099, 101–107, 109–111, 113–115, 118, 120–124, 126, 128–135, 138–142, 144–148, 150, 152–155, 157–168
  - SwRS-MDOKFSTUDIO-PALETTE: 002–009, 011–016, 018–020, 022–030, 032–035, 037–038, 040–042, 044, 046–047, 051, 055–057, 059–068, 070–071, 073–077, 079–082, 084–085, 087–088, 090–091, 093–108, 110–113, 116–122, 128–129, 131, 134, 139, 141–146, 151–152, 154–159, 161–173, 175–177, 179–182, 184–191, 193–195, 197–202, 204–212, 214–216, 218–228, 230–231, 233–237, 239, 241, 243–251, 253–255, 257–262, 264–274
  - SwRS-MDOKFSTUDIO-REVIEW: 002–003, 005–011, 013–016, 018–020, 022–027, 029–037, 039–043, 045–048, 050–053, 055–064, 066–068, 072, 075–080, 082–085, 087–093, 095–099, 102–106, 108–118, 120–124, 126–132, 134–138, 140–142, 144–151, 153–155, 157–159, 161–166, 168–170, 172–177, 179–185, 187–189, 191, 193–194, 196–199, 201–202, 204–206, 209–213, 215–217
  - SwRS-MDOKFSTUDIO-TABLE: 002–005, 007–012, 014–017, 019–024, 028–029, 031–033, 036–043, 049–054, 056–063, 065–069, 071–072, 075, 077–079, 081–084, 086–090, 092–093, 095–101, 103–105, 107–110, 112–114, 116, 118–129
  - SwRS-MDOKFSTUDIO-THEME: 002–012, 014–015, 017, 019–023, 026–030, 032–033, 035–037, 039–042, 044–054, 057–058
  - SwRS-MDOKFSTUDIO-TOOLBAR: 002–006, 008–012, 014–017, 019–021, 023–024, 026–029, 031–032, 034–036, 038–039, 041–044, 046–053, 055, 057, 060–064, 066–069, 073–076, 078, 080–082, 084, 086–089, 091–093, 095–097, 099–101, 103–112, 114–116, 118–119, 121, 123–125, 127, 129–149
  - SwRS-MDOKFSTUDIO-TRUST: 002–004, 008–010, 013–021, 023–024, 026–035, 037–041, 043–049, 051, 053–054, 056–058, 060, 066–069, 071, 076–085, 087–089
- Verification: `okfreq validate --prose --check-links`, `lint --check`, `update-coverage --check`,
  `okfreq trace` (no missing id, no duplicate), `just check` and `just preflight` pass (440 active
  requirements).

## 2026-10-24

- Created the okfreq requirements bundle for the Markdown OKF-Schema Studio: two tiers (StRS,
  SwRS) with the prefixes `StRS-MDOKFSTUDIO` and `SwRS-MDOKFSTUDIO`, 16 scopes mapped to the e2e
  groups of `test/shared/e2eGroups.ts`, the strict StRS coverage mode
  `linked-swrs-and-validation-test`, a local guideline that specializes the okfreq baseline, and
  the checks `just requirements-lint` (part of `just check`) and `just requirements-report`
  (part of `just preflight`). okfreq is a project dependency (`okf-schema` 0.13.0, dependency
  group `requirements`) and runs through `uv run`. No requirement exists yet.
  Verification: `okfreq validate`, `okfreq lint --check` and `okfreq update-coverage --check` pass
  on the empty bundle (see the pull request for the run).

### Batch 1

- Added the first requirements: 27 StRS and 237 SwRS for rendering-core (5 / 68), code-blocks
  (4 / 38), gfm (4 / 38) and myst (14 / 93). Each SwRS derives from a StRS and has a nominal
  and a boundary scenario. No traceability markers yet. Verification: `okfreq validate
  --prose --check-links`, `lint --check` and `update-coverage --check` pass (264 requirements).
