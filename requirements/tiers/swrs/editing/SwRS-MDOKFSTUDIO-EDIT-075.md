---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-075
uuid: c0e8b47f-558e-4a78-be2e-186e32853af8
title: Files dropped from the Explorer become links or images
description: When a writer drops local files from the VS Code Explorer onto the
  preview in edit mode with no block editor open, Markdown OKF Studio SHALL
  write at the insertion point nearest the pointer a new block with one relative
  Markdown reference per file, in one undo step.
project: MDOKFSTUDIO
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-016
scenarios:
- id: S1
  title: A Markdown file becomes a link titled by its first heading
- id: S2
  title: An image becomes an image reference
- id: S3
  title: What is refused or left alone
- id: S4
  title: The written reference
- id: S5
  title: A refused drop says why on screen
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/dropReferences.ts
- src/core/preview/styles/editModeStyles.ts
- src/core/protocol/pageToHost.ts
- src/page/features/fileDrop.ts
- src/page/features/hostHandlers.ts
- src/page/features/insertPoints.ts
- src/page/modules/dropFiles.ts
- src/session/features/sourceEdits.ts
tested_in_files:
- test/core/mapping/dropReferences.test.ts
- test/host-web/webHost.test.ts
- test/integration/dropFiles.test.ts
- test/page/dropNoticeInChromium.test.ts
- test/page/modules/dropFiles.test.ts
- test/page/runtimeFileDrop.test.ts
- test/session/dropFiles.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Files dropped from the Explorer become links or images

### Normative behavior

When a writer drops local files from the VS Code Explorer onto the preview in edit mode with no
block editor open, Markdown OKF Studio SHALL write at the insertion point nearest the pointer a new
block with one relative Markdown reference per file, in one undo step.

### Scenario S1 (nominal): A Markdown file becomes a link titled by its first heading

- GIVEN the preview in edit mode with no editor open and a Markdown file whose first heading is "Getting started" in the folder of the document
- WHEN the writer drags the file over the lower half of a paragraph and drops it
- THEN the insertion bar after that paragraph shows the drop marker while the file is over the page, and on the drop a new block `[Getting started](The%20Guide.md)` is written after the paragraph in one undo step

### Scenario S2 (nominal): An image becomes an image reference

- GIVEN the same preview and a png file in a sibling folder, dropped together with a Markdown file that has no heading
- WHEN the writer drops them after the last paragraph
- THEN one new block `![logo](../img/logo.png) [plain](plain.md)` is written after it: the image takes its file name without extension as alt text, and the file without heading takes its name

### Scenario S3 (boundary): What is refused or left alone

| Case | Outcome |
| --- | --- |
| a drag that carries no file addresses, a block editor or property editor open, or edit mode off | no marker, no message; the page does nothing |
| a file outside every workspace folder, also by a path that leads there by `..` or by a symbolic link (a standalone document takes any file), a network address, or an address that is not `file:` | not written; when none is left the drop is refused (S5) and the source is unchanged |
| a preview with restricted reads and a Markdown file | the file is not read: its link text is its name without extension |
| a file that VS Code holds read-only | refused with "This file is read-only in VS Code." (S5), nothing written |
| a document that is not a saved file, a stale version | refused with a reason (S5), nothing written |
| the insertion point is next to a block that comes from an included file | refused with the reason of a refused paste of blocks (S5) |
| more than 50 files in one drop | the page sends the first 50 |
| a file on another drive than the document, or a name with angle brackets or a line break | no reference for that file; when none can be referenced the drop is refused (S5) |

### Scenario S4 (boundary): The written reference

| Part | Outcome |
| --- | --- |
| destination | relative to the folder of the document (also for a file outside it, when the document is standalone), `/` separators, spaces and parentheses percent-encoded |
| link text | first heading of a Markdown file (md, markdown, mdx; first 64 KiB, outside front matter and code, emphasis marks removed); else the name without extension; `[`, `]` and `\` escaped |
| several files | their references on one line separated by a space, in drag order |

### Scenario S5 (boundary): A refused drop says why on screen

| Case | Outcome |
| --- | --- |
| the host refuses the whole drop, for any reason of S3 | the reason is announced to screen readers, and a notice "Drop refused: " followed by the reason shows by the insertion bar that took the drop; it is written as text, takes no focus and is hidden from screen readers, so the reason is read once |
| 6 seconds later | the notice is gone |
| the answer arrives after the page took a newer render | the page discards it: no notice and no announcement |
| an in-place update of the page within the 6 seconds builds that bar again | the notice moves to the bar that replaced it and keeps the rest of its time |
| several bars share the line of the drop (bars among included blocks), or another drop was sent before the answer | the notice shows at the bar that took the drop it answers; an earlier drop accepted late leaves a later refusal's notice |
| another drop is refused, or a drop is accepted, while it shows | the new notice replaces it; an accepted drop removes it |
| that bar is outside the window, or the toolbar or the heading band would cover the notice | the notice shows at the edge of the window nearest to the bar, clear of the toolbar; the page does not scroll |
| a drop written in part, a drag the page ignores (S3), or a refused copy, cut, paste or delete of blocks | no notice |

### Verification notes

- Method: test/core/mapping/dropReferences.test.ts (heading, escaping, relative encoding, images)
- Method: test/page/modules/dropFiles.test.ts and test/page/runtimeFileDrop.test.ts (drag data, nearest bar, marker, message)
- Method: test/session/dropFiles.requirements.test.ts (host: workspace check of the path and of the real path, heading read, no read under restricted reads, standalone document, read-only file, edit, refusals)
- Method: test/page/runtimeFileDrop.test.ts (the notice of a refused drop: place, text, duration, replacement, which drop it answers, hidden from screen readers, no focus) and test/page/dropNoticeInChromium.test.ts (real browser: a bar outside the window, the toolbar, no scroll, bars of included blocks, a render while it shows)
- Method: test/integration/dropFiles.test.ts (real VS Code window: drag events from the Explorer over the preview, marker and written source)
- Detail: an image (png, jpg, jpeg, gif, svg or webp) becomes ![name](path), any other file [title](path), with the first heading of a Markdown file as its title, which a preview with restricted reads does not read (S3); the page marks the nearest insertion point while the files are over it.
- Criteria: the text outside the inserted block is identical before and after the drop.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-030: the new block goes in like a paste of blocks.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-016](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-016.md): A writer pastes screenshots and rich text safely as Markdown
<!-- okf:links:end -->
