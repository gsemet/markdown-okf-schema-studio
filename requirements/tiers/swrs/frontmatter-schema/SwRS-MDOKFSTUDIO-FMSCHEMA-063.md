---
type: SwRS
id: SwRS-MDOKFSTUDIO-FMSCHEMA-063
uuid: 1c0855da-c0b6-4e22-8248-40eb8db55ff9
title: Each link value shows whether it resolves
description: "When a properties table with annotated link values is rendered, the
  extension SHALL show each link on the first paint as a pending, keyboard-focusable
  link that can already be followed, in the colour of the surrounding text, unless
  its resolution is already known for the revision (shown resolved at once), and,
  about 150 ms later, replace the table in place so that a resolving link is a keyboard-focusable
  link whose tooltip starts with the workspace-relative path of the target, and an
  unresolved link shows its text followed by an error or warning mark and a plain
  label, with the full \"[E10]\" or \"[W15]\" message in a keyboard-focusable tooltip."
project: markdown-okf-schema-studio
scope: frontmatter-schema
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FMSCHEMA-014
depends_on:
- SwRS-MDOKFSTUDIO-FMSCHEMA-050
- SwRS-MDOKFSTUDIO-FMSCHEMA-055
scenarios:
- id: S1
  title: Valid link
- id: S2
  title: List of links
- id: S3
  title: Link that does not resolve
- id: S4
  title: Plain labels of the problems
- id: S5
  title: First paint
- id: S6
  title: Pending link has no Studio tooltip
- id: S7
  title: Links resolved after the render
- id: S8
  title: Document changed meanwhile
- id: S9
  title: Pending link can be activated
- id: S10
  title: Failed resolution leaves no pending link
- id: S11
  title: Shown again after the resolution
- id: S12
  title: Links resolved once per revision
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/fileLinks.ts
- src/core/frontmatter/okfFrontmatter.ts
- src/core/frontmatter/propertiesTable.ts
- src/core/preview/styles/propertiesStyles.markers.ts
- src/session/features/frontmatter.ts
tested_in_files:
- test/core/frontmatter/linkFiles.memory.test.ts
- test/core/frontmatter/propertiesTable.test.ts
- test/integration/previewEditing.test.ts
- test/integration/realInput/pendingLink.ts
- test/page/pendingLinkLookInChromium.test.ts
- test/page/runtimeFrontmatterFields.test.ts
- test/page/runtimeScroll.test.ts
- test/session/frontmatterOnce.test.ts
- test/session/linkEnrichment.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-FMSCHEMA-064
- SwRS-MDOKFSTUDIO-FMSCHEMA-065
- SwRS-MDOKFSTUDIO-FMSCHEMA-066
- SwRS-MDOKFSTUDIO-FMSCHEMA-086
---
## Each link value shows whether it resolves

### Normative behavior

When a properties table with annotated link values is rendered, the extension SHALL show each link on the first paint as a pending, keyboard-focusable link that can already be followed, in the colour of the surrounding text, unless its resolution is already known for the revision (shown resolved at once, scenario S12), and, about 150 ms later, replace the table in place so that a resolving link is a keyboard-focusable link whose tooltip starts with the workspace-relative path of the target, and an unresolved link shows its text followed by an error or warning mark and a plain label, with the full "[E10]" or "[W15]" message in a keyboard-focusable tooltip.

### Scenario S1 (nominal): Valid link

- GIVEN a link value t.md that resolves to bundle/docs/t.md
- WHEN the table is rendered
- THEN the Value cell holds a focusable link t.md whose tooltip starts with bundle/docs/t.md, carrying the navigation request okf-link and the status valid

### Scenario S2 (nominal): List of links

- GIVEN a list field whose items are annotated links
- WHEN the table is rendered
- THEN each item is its own link

### Scenario S3 (refusal): Link that does not resolve

| Link value | Table state | Outcome |
| --- | --- | --- |
| nope.md (not found) | Rendered | The text nope.md is followed by the mark ✖ and the label File not found; the text can be focused with the keyboard and its tooltip holds the full [E10] message |
| A bundle-relative link without a bundle root | Rendered | The text is followed by the mark ⚠ and the label Link root unavailable; the tooltip holds the full [W15] message |

### Scenario S4 (boundary): Plain labels of the problems

| Problem | Label |
| --- | --- |
| Target not found | File not found |
| Target outside the allowed folder | Outside the allowed folder |
| Root unavailable | Link root unavailable |
| Absolute target | Absolute paths are not allowed |
| Several files match | Several files match |
| Empty link | Empty link |
| Any other E10 | Invalid link |
| Any other W15 | Link unavailable |

### Scenario S5 (nominal): First paint

- GIVEN a document with annotated links
- WHEN the preview is first rendered
- THEN each link is a keyboard-focusable link carrying the navigation request okf-link and the status pending; it shows its text and a spinner labelled File links are being resolved, is marked busy, takes the colour of the surrounding text (text, underline and spinner, in every theme and pointer state, with a focus ring only from the keyboard) and has no Studio link tooltip

### Scenario S6 (refusal): Pending link has no Studio tooltip

- GIVEN the pointer is moved over a pending link
- WHEN the pointer rests on it
- THEN the Studio link tooltip is not shown

### Scenario S7 (nominal): Links resolved after the render

- GIVEN a rendered table with pending links
- WHEN 150 ms pass
- THEN the table is swapped in place and no spinner is left

### Scenario S8 (refusal): Document changed meanwhile

- GIVEN the document, the render or the panel changed before the timer fired, or a block or field editor is open
- WHEN the timer fires
- THEN a stale result is dropped and nothing is patched, and while an editor is open the swap waits

### Scenario S9 (nominal): Pending link can be activated

- GIVEN a table in its first paint with a pending link
- WHEN the writer clicks it or presses Enter on it
- THEN the link is an anchor carrying its own navigation request, so the activation posts that request exactly like a resolved link; the link shows no Studio tooltip

### Scenario S10 (refusal): Failed resolution leaves no pending link

- GIVEN the resolution of the links fails
- WHEN the failure is caught
- THEN each pending link is shown as unavailable with the W15 message "The linked files could not be resolved: {reason}", and the table is patched

### Scenario S11 (nominal): Shown again after the resolution

- GIVEN the panel was hidden and discarded while its links were pending, and the resolution finished meanwhile
- WHEN the panel is shown again and the page signals ready
- THEN the host posts the resolved table again, so the shown table has no pending link and needs no refresh

### Scenario S12 (boundary): Links resolved once per revision

| Input | Outcome |
| --- | --- |
| An edit, its 300 ms refresh and its render | the links of that revision are resolved once |
| A further edit that changes no link-bearing value (a value of an annotated field, its annotation, the directory of its schema) and no setting | the links are not resolved again: the table keeps the resolved links of the earlier revision |
| An edit of a link-bearing value, or a change of a frontmatter setting or of the workspace roots | the links are resolved once more |
| A linked target changed on disk (reported by its own watch or by the watch of its folder), or saved in an editor | the links are resolved once more, after the 150 ms delay |
| A Markdown file appears or disappears in a workspace root (the filename-stem index changes), a schema file changes (the explicit refresh), or a link is clicked and re-resolved | the next analysis resolves every link again |

### Known issues

- Known issue: a target created or deleted without any watched event (the host reports nothing for its folder) is shown as it was until a link-bearing edit, a save, an explicit refresh or a change of the filename-stem index.
- Known issue: a pending link still carries the native title "Loading linked file" and its spinner the native title "File links are being resolved", so the browser may show a plain tooltip.

### Related requirements

- SwRS-MDOKFSTUDIO-FMSCHEMA-050: the resolution that gives the status.
- SwRS-MDOKFSTUDIO-FMSCHEMA-067: the details and the tooltip of a resolved link.

### Verification notes

- Method: test/session/frontmatterOnce.test.ts (links resolved once per revision: the resolutions after an edit, an edit that changes no link-bearing value, one that changes one, a changed or saved linked target, a changed filename-stem index, a changed setting).
- Method: test/core/frontmatter/propertiesTable.test.ts (valid link, list of links, not found, root unavailable, labels, first paint), test/integration/previewEditing.test.ts (valid link, problem tooltip), test/integration/realInput/markers.ts (keyboard focus and tooltip of a problem), test/page/runtimeScroll.test.ts (tooltip of a problem), test/session/linkEnrichment.test.ts (the pending anchor, a failed resolution, the table posted again to a reloaded page), test/page/runtimeFrontmatterFields.test.ts (click, Enter and edit mode on a pending link, no tooltip), test/page/pendingLinkLookInChromium.test.ts (the pending link keeps the colour of its cell in every theme and state, and shows a focus ring only from the keyboard), test/integration/realInput/pendingLink.ts (a real click, hide and show), test/visual/scenarioDefinitions1.ts (first paint, pending link, resolved after render, document changed meanwhile; the timer is also covered by a unit test of the frontmatter controller).
- Criteria: The link carries the navigation request okf-link and the status valid; on the first paint, the status pending. A pending link looks like the text around it, as it did before it could be followed. The tooltip of a problem is shown by the Studio link tooltip on hover and focus. The first render and the 300 ms table refresh do not touch the file system for links. A new request restarts the 150 ms timer.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FMSCHEMA-014](../../strs/frontmatter-schema/StRS-MDOKFSTUDIO-FMSCHEMA-014.md): Frontmatter link fields resolve, show their status and can be followed
- Depends on:
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-050](SwRS-MDOKFSTUDIO-FMSCHEMA-050.md): Links resolve from the configured or default root and stay inside it
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-055](SwRS-MDOKFSTUDIO-FMSCHEMA-055.md): A filename stem resolves when exactly one file matches
- Supersedes:
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-064](SwRS-MDOKFSTUDIO-FMSCHEMA-064.md): A link that does not resolve shows its problem
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-065](SwRS-MDOKFSTUDIO-FMSCHEMA-065.md): Links are shown as pending on the first paint
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-066](SwRS-MDOKFSTUDIO-FMSCHEMA-066.md): Links are resolved about 150 ms after the render
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-086](SwRS-MDOKFSTUDIO-FMSCHEMA-086.md): A link problem is keyboard-focusable and explained in its tooltip
<!-- okf:links:end -->
