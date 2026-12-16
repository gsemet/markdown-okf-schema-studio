---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-036
uuid: 2c6fc602-53b5-4aee-93d8-11f009c21871
title: A chevron folds the section under a heading and unfolds it again
description: When the reader presses the chevron of a heading, or the section
  shortcut with that heading current, Markdown OKF Studio SHALL hide every block
  after the heading up to the next heading of the same or a higher level, and
  show them again on the next press.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-011
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-074
scenarios:
- id: S1
  title: Fold a section
- id: S2
  title: Which headings fold and where a section ends
- id: S3
  title: The chevron is shown when it is useful
- id: S4
  title: Folded blocks take no room
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentLayoutStyles.ts
- src/core/state/headingFold.ts
- src/page/modules/headingFold.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/core/state/headingFold.test.ts
- test/page/modules/headingFold.test.ts
- test/visual/capture_layout_checks.py
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A chevron folds the section under a heading and unfolds it again

### Normative behavior

When the reader presses the chevron of a heading, or the section shortcut with that heading current,
Markdown OKF Studio SHALL hide every block after the heading up to the next heading of the same or a
higher level, and show them again on the next press.

### Scenario S1 (nominal): Fold a section
- GIVEN content with an h2 B followed by two paragraphs, an h3 C with a paragraph, and then an h2 D
- WHEN the reader presses the chevron of B
- THEN the two paragraphs, C and its paragraph are hidden (data-okf-folded, hidden="until-found"), B and D stay shown, the chevron of B has aria-expanded false and the heading has data-okf-fold="closed"; pressing it again shows the blocks and sets data-okf-fold="open"

### Scenario S2 (boundary): Which headings fold and where a section ends
| Input | Outcome |
| --- | --- |
| A heading directly followed by a heading of the same or a higher level, or by nothing | It has no chevron, because its section is empty |
| An h3 inside a folded h2 that is itself folded | It stays hidden until the h2 opens; its own fold state is kept |
| A folded h3 followed by an h2 | The section ends at the h2, which stays shown |
| A heading inside an admonition or the properties table | It is not a top-level block of the content and has no chevron |
| The chevron is pressed in edit mode | The click is taken by the chevron: no block editor opens and the editor does not reveal the source |
| The chevron is pressed while a block editor or the frontmatter editor is open | Nothing folds |
| The section shortcut (Ctrl+Alt+[, Cmd+Alt+[ on macOS) with focus outside a text box | The section of the focused heading, or of the last heading at the reading line, folds or unfolds; a heading without a section stands for the heading above it; the key typed in a text box does nothing |

### Scenario S3 (nominal): The chevron is shown when it is useful
- GIVEN a heading with a section
- WHEN the pointer is over the heading, the chevron has the focus, or the section is folded
- THEN the chevron is visible; otherwise it is transparent but still reachable by keyboard

### Scenario S4 (boundary): Folded blocks take no room
- GIVEN a folded section
- WHEN the page is laid out
- THEN the hidden blocks have no margin, padding or border, so the folded heading is followed by the next heading at the spacing of two headings

### Verification notes

- Method: test/core/state/headingFold.test.ts (planHeadingFold: the hidden range of a folded heading, the nesting and an empty section; sectionEnd and hasSection).
- Method: test/page/modules/headingFold.test.ts (a chevron only on a heading with a section; pressing it folds up to the next heading of the same level, marks aria-expanded and data-okf-fold, stops the click, and a second press unfolds; the shortcut folds the section at the reading line or the focused heading, accepts Cmd as Ctrl and ignores a text box and other chords).
- Method: test/core/preview/previewStyles.test.ts (the chevron rules: hover, focus and folded visibility; the spacing of a folded block).
- Method: real-window screenshots of a folded document in the cream and a dark theme (CR 143, reports/shots).
- Method: test/visual/capture_layout_checks.py (check_heading_fold, run on every toolbar scenario in Chromium: the Fold button folds the sections, the folded blocks are hidden until found, keep no height and leave the headings shown, the text is unchanged, and a chevron folds and unfolds one section).
- Criteria: hidden blocks equal the blocks between the heading and the next heading of the same or a higher level; the heading stays shown; no document text changes.
- Method: test/page/modules/headingFold.test.ts (the Fold button folds every section that has content and unfolds them, its label and aria-pressed; nothing folds while an editor is open).
- Method: test/session/editCommands.test.ts (runFoldCommand posts the message to the focused preview and refuses when none is focused).
- Method: test/core/protocol/hostToPage.test.ts (the message is addressed to the render and refuses an unknown command).
- Method: test/security/package-contract.test.ts (the two commands and their palette conditions).
- Method: test/core/preview/previewStyles.test.ts (the Fold button of the toolbar).
- Method: test/visual/capture_layout_checks.py (check_heading_fold: the Fold button folds every section with content in Chromium, shows aria-pressed true, and a second press unfolds them).
- Criteria: after fold all each heading with a section carries data-okf-fold="closed"; after unfold all no block carries data-okf-folded.
- The heading stays shown with its chevron marked folded.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-074: the chevron fold of one section, split from this requirement.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-011](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-011.md): A reader folds and unfolds the sections of a document
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-074](SwRS-MDOKFSTUDIO-PREVIEW-074.md): Fold all and Unfold all fold every section of the preview
<!-- okf:links:end -->
