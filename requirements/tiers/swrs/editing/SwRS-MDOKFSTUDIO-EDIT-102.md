---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-102
uuid: 3bace65b-fb1d-4958-9d49-2a057769e3ea
title: "The Document link button writes a link to a picked Markdown file"
description: "When the writer presses Document link, Markdown OKF Studio SHALL ask
  the host for a native Markdown file dialog, keep the editor open while it is shown,
  and write a document role with the picked path, relative to the document and without
  its extension, in place of the selection."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-014
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-TRUST-016
- SwRS-MDOKFSTUDIO-EDIT-080
scenarios:
- id: S1
  title: Picked
- id: S2
  title: Dialog and path of the host
- id: S3
  title: Cancelled
- id: S4
  title: Refused answers
- id: S5
  title: Selection and path forms in the page
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/inlineEditActions.ts
- src/session/features/hostRequests.ts
tested_in_files:
- test/core/mapping/mystTargets.test.ts
- test/core/protocol/pageToHost.test.ts
- test/page/modules/editActions.test.ts
- test/page/modules/editPalette.test.ts
- test/page/runtimePaletteActions.test.ts
- test/session/paletteReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Document link button writes a link to a picked Markdown file

### Normative behavior

When the writer presses Document link, Markdown OKF Studio SHALL ask the host for a native Markdown file dialog, keep the editor open while it is shown, and write a document role with the picked path, relative to the document and without its extension, in place of the selection.

### Scenario S1 (nominal): Picked

- GIVEN an open editor and the path ../guide/setup picked
- WHEN the host answers
- THEN the text is {doc}`../guide/setup` and the editor stayed open during the dialog

### Scenario S2 (nominal): Dialog and path of the host

- GIVEN a trusted, saved document docs/a.md, previewPickDocument with a valid editId and the file docs/guide/setup.md picked
- WHEN the host handles it
- THEN the path is guide/setup; a native dialog opens in the folder of the document, filtered to md and markdown files, with the label Link document, and the answer is the picked file as a path relative to the document with forward slashes and without the md or markdown extension

### Scenario S3 (refusal): Cancelled

- GIVEN the dialog cancelled
- WHEN the host answers
- THEN the answer is ok true with cancelled true, nothing is inserted, the text box has the focus and the next blur saves again

### Scenario S4 (refusal): Refused answers

| Input | Outcome |
| --- | --- |
| a path on another Windows drive, or a name with a backtick, an angle bracket or a line break | ok false with the reason That file name cannot be written in a {doc} link. |
| a document that is out of date or is not a file | ok false with the reason The preview is out of date, or the document is not a file. |
| a failed dialog | ok false with the message of the error (a value that is not an Error as its string) |
| a previewPickDocument message without a non-empty editId of at most 100 characters | ignored by the envelope check |

See SwRS-MDOKFSTUDIO-TRUST-011, SwRS-MDOKFSTUDIO-TRUST-003, SwRS-MDOKFSTUDIO-TRUST-013 and SwRS-MDOKFSTUDIO-TRUST-016.

### Scenario S5 (boundary): Selection and path forms in the page

| Input | Outcome |
| --- | --- |
| a one-line selection | the role is written with the selected text and the path in angle brackets |
| a picked path with a backtick or an angle bracket | no edit |

### Verification notes

- Method: test/page/modules/editPalette.test.ts (T30: Document asks the host for a file and inserts the path; a cancelled pick inserts nothing; checks the picked and cancelled scenarios)
- Method: test/page/modules/editActions.test.ts, with its markers in test/page/modules/editActions.test.ts (T30: doc inserts {doc} with the picked path; checks the picked and boundary scenarios)
- Method: test/page/runtimePaletteActions.test.ts (T30: the editor stays open while the host's file dialog has the focus and the answer is inserted; a cancelled file dialog inserts nothing and the blur saves again; checks the picked and cancelled scenarios)
- Method: test/core/mapping/mystTargets.test.ts (docReference gives a POSIX path relative to the document, without the extension; checks the dialog and path scenario)
- Criteria: The options passed to the host's dialog (folder of the document, the Markdown filter for md and markdown, the button Link document) are asserted by test/session/paletteReq.requirements.test.ts (`the document picker opens in a restricted-reads preview and in a writable one`); no test opens the real dialog. The refused and failed answers are tested in the same file.
- Details: the request is previewPickDocument; the dialog is filtered to md and markdown files; the role is written {doc} with the path in backticks.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-014](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-014.md): A writer picks labels, documents, citations and code languages
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
  - [SwRS-MDOKFSTUDIO-TRUST-003](../trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
  - [SwRS-MDOKFSTUDIO-EDIT-080](SwRS-MDOKFSTUDIO-EDIT-080.md): A palette action edits in one undo step or leaves the text as is
<!-- okf:links:end -->
