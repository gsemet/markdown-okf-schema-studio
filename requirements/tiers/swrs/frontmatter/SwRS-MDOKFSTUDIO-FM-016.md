---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-016
uuid: c38ecdda-1899-40f9-a200-e7f840fb9219
title: A reader sees fields and an excerpt of the linked file
description: "When a link annotation lists fields to show, Markdown OKF Studio SHALL
  show the details of the resolved target with the link, adding the listed frontmatter
  fields to its tooltip and an excerpt beside it, and refreshing them when the target
  changes on disk."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-004
depends_on:
- SwRS-MDOKFSTUDIO-FM-015
- SwRS-MDOKFSTUDIO-FM-012
scenarios:
- id: S1
  title: Tooltip fields found
- id: S2
  title: Tooltip fields missing or structured
- id: S3
  title: Excerpt beside the link
- id: S4
  title: Line of the marker
- id: S5
  title: No line label
- id: S6
  title: Details refresh when the target changes on disk
- id: S7
  title: Tooltip opens on hover and focus
- id: S8
  title: Tooltip closes
- id: S9
  title: Fields past the first 64 KiB are unavailable
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/fileLinks.ts
- src/core/frontmatter/propertiesTable.ts
- src/core/navigation/previewNavigation.ts
- src/node-services/linkedTargetWatch.ts
- src/page/features/linkTooltip.ts
tested_in_files:
- test/core/frontmatter/fileLinks.test.ts
- test/core/frontmatter/frontmatterFence.test.ts
- test/core/frontmatter/propertiesTable.test.ts
- test/core/navigation/previewNavigation.holes.test.ts
- test/core/navigation/previewNavigation.test.ts
- test/host-memory/memoryHostSession.test.ts
- test/integration/previewEditing.test.ts
- test/node-services/linkedTargetWatch.test.ts
- test/node-services/nodeServices.test.ts
- test/page/linkTooltipPending.test.ts
- test/page/runtimeFrontmatterTooltips.test.ts
- test/session/eventFanOut.test.ts
- test/visual/scenarioDefinitions2.ts
- test/walks/frontmatter.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A reader sees fields and an excerpt of the linked file

### Normative behavior

When a link annotation lists fields to show, Markdown OKF Studio SHALL show the details of the resolved target with the link, adding the listed frontmatter fields to its tooltip and an excerpt beside it, and refreshing them when the target changes on disk.

### Scenario S1 (nominal): Tooltip fields found

- GIVEN tooltip_shows_fields owner and count and a target whose frontmatter has owner Bob and count 3
- WHEN the table is rendered
- THEN the tooltip lists the path, then owner: Bob and count: 3

### Scenario S2 (boundary): Tooltip fields missing or structured

| Listed field | Outcome |
| --- | --- |
| Absent from the target's frontmatter | Not in the tooltip |
| Holding a mapping (not a string, number or boolean) | Not in the tooltip |
| Named `__proto__`, `constructor` or `toString` and holding a value | In the tooltip and the excerpt, as any other field |
| Target with a leading byte-order mark | Read normally |

### Scenario S3 (nominal): Excerpt beside the link

| Setup | Outcome |
| --- | --- |
| preview_shows_fields description and a target whose description spans two lines | The excerpt shows the two lines joined by a single space (whitespace collapsed; several fields are joined by "; ") |
| An excerpt longer than the room | Clipped with an ellipsis by CSS; the excerpt element has the full text in its own title |
| A preview field that the target does not define | No excerpt is shown |

### Scenario S4 (nominal): Line of the marker

- GIVEN basename_marker Evidence, id_marker id, the document id dd, show_line_number true and a target whose tenth line is Evidence dd
- WHEN the table is rendered
- THEN the link shows line 10 (the 1-based line of the first line of the target that carries the marker followed by the document identity)

### Scenario S5 (boundary): No line label

| Input | Outcome |
| --- | --- |
| A target without a line carrying the marker and the identity | No line label is shown |
| An id_marker that names a field the document does not define | No line label is shown and the file name is not used instead |
| The line Evidence ddx while the identity is dd | Does not match (the identity must be followed by the end of the line or a character that is not a letter, digit, underscore or hyphen) |
| The line xEvidence dd | Does not match (the marker must start the line or follow whitespace) |
| An annotation without id_marker | The file name stem without extension of the document itself (not of the target) is the identity |

### Scenario S6 (nominal): Details refresh when the target changes on disk

| Event | Outcome |
| --- | --- |
| A link showing a tooltip field of its target, and the target is saved with a new value | The link details are resolved again and show the new value |
| The target is created | The link details are resolved again |
| The target is deleted | The link turns into the not-found problem |

### Scenario S7 (nominal): Tooltip opens on hover and focus

| Trigger | Outcome |
| --- | --- |
| The pointer rests on a resolved link near the middle of the page | A tooltip with its title appears below it, at most 480 px wide |
| A link at the bottom of the page is focused | The tooltip is placed above it and stays clear of the toolbar |
| A link out of view is focused | The page scrolls to it and the tooltip shows next to it |
| The page updates the properties table while a link has the focus | The link at the same place in the same field has the focus again, with its tooltip unless that had been closed (scenario S8) |
| A link that is pending | No tooltip (see SwRS-MDOKFSTUDIO-FM-015) |
| An invalid or unavailable span | Focusable, with the same tooltip |

### Scenario S8 (nominal): Tooltip closes

| Trigger | Outcome |
| --- | --- |
| Escape is pressed | The tooltip is removed and the link has its title back |
| The page scrolls, other than to bring a link that just got the focus into view | The tooltip is removed |
| The page resizes, the pointer and focus leave the link, or a click lands elsewhere | The tooltip is removed |

### Scenario S9 (boundary): Fields past the first 64 KiB are unavailable

- GIVEN a linked file that starts with a frontmatter block that does not end within its first 64 KiB, and a link that lists tooltip fields
- WHEN the link is shown
- THEN only the first 64 KiB of the file is read and the tooltip adds a line saying the fields are unavailable because the frontmatter does not end within them

### Verification notes

- Method: test/core/frontmatter/fileLinks.test.ts (tooltip fields, marker line, no matching line, identity rules), test/core/frontmatter/frontmatterFence.test.ts (byte-order mark), test/core/frontmatter/propertiesTable.test.ts (excerpt, no value), test/core/navigation/previewNavigation.test.ts (line of the marker), test/integration/previewEditing.test.ts (tooltip fields, marker line, target saved and deleted), test/node-services/linkedTargetWatch.test.ts (target watcher, direct watch), test/page/runtimeFrontmatterTooltips.test.ts (hover, no room below, Escape, scroll and the other closing triggers), test/walks/frontmatter.test.ts (a link out of view focused with the keyboard, the focused link across a table update and body edits, a closed tooltip staying closed), test/page/linkTooltipPending.test.ts (a link focused while its file is resolved), test/visual/scenarioDefinitions2.ts (excerpt).
- Method: test/session/eventFanOut.test.ts (previews linking one target share its host and direct watches; at most 256 targets are watched, a target past the cap gets none and relies on the preview-wide watcher and the save handler).
- Criteria: The clipping of the excerpt is done by CSS. The identity is the string value of the id_marker field of the document; the file name without extension is used only when the annotation has no id_marker. The folder of the target is watched without recursion and events naming the target (or no name) count; the watcher is backed by the preview-wide file watcher. While a tooltip is open, the link's title is removed and aria-describedby points to the tooltip; closing restores both. Invalid and unavailable spans are focusable and have the same tooltip.
- Detail: the annotation keys are `tooltip_shows_fields`, `preview_shows_fields` and `show_line_number`; the tooltip gets one `name: value` line per listed field found in the target's frontmatter, counting only string, number and boolean values, and the excerpt shows the listed preview fields and the line of its marker; the tooltip is presented on hover and focus until it closes (scenarios S7 and S8); only the first 64 KiB of the target are read (scenario S9).

### Known issues

- Known issue: a link whose annotation lists no tooltip field and no preview field and sets no show_line_number gets no watcher of its own and relies on the preview-wide watcher.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-015: the link, its status and its first-paint state.
- SwRS-MDOKFSTUDIO-FM-012: the annotation fields that select the details.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-004](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-004.md): A writer sees link fields resolve, show their status and be followed
- Depends on:
  - [SwRS-MDOKFSTUDIO-FM-015](SwRS-MDOKFSTUDIO-FM-015.md): A reader sees whether each link value resolves
  - [SwRS-MDOKFSTUDIO-FM-012](SwRS-MDOKFSTUDIO-FM-012.md): A writer sees link fields declared by x-okf-link annotations
<!-- okf:links:end -->
