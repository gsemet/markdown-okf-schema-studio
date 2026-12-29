---
type: StRS
id: StRS-MDOKFSTUDIO-GFM-003
uuid: d654f329-2a60-4bd7-b7dd-9206a014e8b8
title: A reader reads GitHub Flavored Markdown as on GitHub, safely
description: When a document uses bare http(s), www, e-mail or xmpp addresses,
  strikethrough or pipe tables, Markdown OKF Studio SHALL show them as GitHub
  would, in both LF and CRLF files, and show unsafe HTML as text or drop it, and
  drop unsafe link schemes.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-18T15:11:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-18T15:11:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Paste a link and a table
- id: S2
  title: Alerts and raw HTML tables
user_need: A writer needs pasted addresses, struck text and pipe tables to look
  in the preview as they do on GitHub, whatever the line endings, so that no
  unsafe content ever reaches the page.
derived_by:
- SwRS-MDOKFSTUDIO-GFM-013
- SwRS-MDOKFSTUDIO-GFM-014
- SwRS-MDOKFSTUDIO-GFM-015
- SwRS-MDOKFSTUDIO-GFM-016
- SwRS-MDOKFSTUDIO-GFM-017
- SwRS-MDOKFSTUDIO-GFM-019
- SwRS-MDOKFSTUDIO-GFM-020
- SwRS-MDOKFSTUDIO-PREVIEW-012
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/gfm.test.ts
accepted_in_files:
- test/integration/acceptance/gfm.acceptance.ts
---

## A reader reads GitHub Flavored Markdown as on GitHub, safely

### Normative behavior

When a document uses bare http(s), www, e-mail or xmpp addresses, strikethrough or pipe tables, Markdown OKF Studio SHALL show them as GitHub would, in both LF and CRLF files, and show unsafe HTML as text or drop it, and drop unsafe link schemes.

### Preserved stakeholder intent

Writers expect a pasted address to be clickable as on GitHub, without code samples or existing links being altered. They expect strikethrough and pipe tables to look in the preview as they do on GitHub, whatever the line endings of the file, and expect unsafe content never to reach the preview.

### Rationale and constraints

- Applies to documents using LF or CRLF line endings.
- Only http(s), www, e-mail and xmpp addresses become links; code, existing links and unsafe schemes stay plain text, trailing sentence punctuation stays outside the link, and editing a paragraph still shows the raw URL text.
- Scripts, styles and frames are shown as text and never run; other active content is removed.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    W->>P: writes GitHub Flavored Markdown, in an LF or a CRLF file
    alt a bare http(s), www, e-mail or xmpp address in prose
        P-->>W: a link, trailing punctuation kept outside
    else an address in code, in a link or with another scheme
        P-->>W: plain text
    end
    opt strikethrough or a pipe table
        P-->>W: struck text and the table with its column alignment, as on GitHub
    end
    opt unsafe HTML or an unsafe link scheme
        P-->>W: shown as text or dropped, never run
    end
```

### Main paths

#### Path S1: Paste a link and a table

1. Prose holds a bare URL
   - SwRS-MDOKFSTUDIO-GFM-013: the page renders it as a link that follows the Markdown link policy
   - Option SwRS-MDOKFSTUDIO-GFM-013 (refusal): text with another meaning or another scheme is left unlinked
2. The URL is a link, and the prose holds struck text, a footnote or a pipe table
   - SwRS-MDOKFSTUDIO-GFM-014: the page renders the struck text
   - Option SwRS-MDOKFSTUDIO-GFM-014 (boundary): three or more tildes, a single tilde between letters or digits, and tildes in code stay literal
   - SwRS-MDOKFSTUDIO-GFM-019: the page renders the footnote reference and the footnote text
   - Option SwRS-MDOKFSTUDIO-GFM-019 (boundary): a reference without a definition stays literal
   - SwRS-MDOKFSTUDIO-GFM-020: the page aligns each column as the delimiter row says
   - Option SwRS-MDOKFSTUDIO-GFM-020 (boundary): columns without alignment follow the default
3. The struck text, the footnote and the aligned table are drawn

#### Path S2: Alerts and raw HTML tables

1. A block quote starts with an alert marker such as [!NOTE]
   - SwRS-MDOKFSTUDIO-GFM-015: the page renders it as an admonition of that type
   - Option SwRS-MDOKFSTUDIO-GFM-015 (refusal): an unknown alert type is not an admonition
2. The alert is drawn as an admonition, and the document holds a raw HTML table
   - SwRS-MDOKFSTUDIO-GFM-017: the page rebuilds the table from the allow-list of tags and attributes
   - Option SwRS-MDOKFSTUDIO-GFM-017 (refusal): unsafe style and active content are removed
3. The raw HTML table is drawn with its spans and safe colours

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-GFM-013](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-013.md): Bare web and mail addresses become safe links
  - [SwRS-MDOKFSTUDIO-GFM-014](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-014.md): One or two matching tildes render as struck-through text
  - [SwRS-MDOKFSTUDIO-GFM-015](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-015.md): A GitHub alert ends where its block quote ends
  - [SwRS-MDOKFSTUDIO-GFM-016](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-016.md): A task list item renders as a checkbox with its source position
  - [SwRS-MDOKFSTUDIO-GFM-017](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-017.md): Raw HTML tables are rebuilt from an allow-list
  - [SwRS-MDOKFSTUDIO-GFM-019](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-019.md): A footnote renders as a reference and a footnote text
  - [SwRS-MDOKFSTUDIO-GFM-020](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-020.md): A pipe table aligns its columns as the delimiter row says
  - [SwRS-MDOKFSTUDIO-PREVIEW-012](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-012.md): README-style HTML renders like GitHub and drops what is unsafe
<!-- okf:links:end -->
