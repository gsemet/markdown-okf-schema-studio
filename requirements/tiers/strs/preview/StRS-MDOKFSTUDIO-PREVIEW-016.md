---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-016
uuid: ec095283-a874-4d71-9759-e51e62e091f0
title: Links open the right target, show where they lead, or are refused with a
  reason
description: "When a reader clicks a link in the preview, the Studio SHALL open its
  target, or refuse it with a reason, show in the tooltip of a link that comes into
  view the file it leads to or the reason it cannot be followed, and never open from
  a link in the page a file outside the workspace roots."
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: See where a link leads and open it
- id: S2
  title: Follow an anchor
user_need: "As a reader, I click a link and land on the right document, line, heading
  or web page. When a link cannot be followed I am told why. I rest the pointer on
  a link and read where it goes before I click, and a small warning icon next to a
  link tells me that its target is missing or blocked. A link in the page cannot take
  me to a file outside my workspace."
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-053
- SwRS-MDOKFSTUDIO-PREVIEW-054
- SwRS-MDOKFSTUDIO-PREVIEW-055
- SwRS-MDOKFSTUDIO-PREVIEW-056
- SwRS-MDOKFSTUDIO-PREVIEW-057
- SwRS-MDOKFSTUDIO-PREVIEW-058
- SwRS-MDOKFSTUDIO-PREVIEW-059
- SwRS-MDOKFSTUDIO-PREVIEW-060
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-004
- SwRS-MDOKFSTUDIO-TRUST-012
- SwRS-MDOKFSTUDIO-TRUST-013
default_owner_email: gaetan@xeberon.net
---

## Links open the right target, show where they lead, or are refused with a reason

### Normative behavior

When a reader clicks a link in the preview, the Studio SHALL open its target, or refuse it with a reason, show in the tooltip of a link that comes into view the file it leads to or the reason it cannot be followed, and never open from a link in the page a file outside the workspace roots.

### Preserved stakeholder intent

As a reader, I click a link and land on the right document, line, heading or web page. When a link cannot be followed I am told why. I rest the pointer on a link and read where it goes before I click, and a small warning icon next to a link tells me that its target is missing or blocked. A link in the page cannot take me to a file outside my workspace.

### Rationale and constraints

- Targets: a heading, a block id, a line, a label or a slug of a Markdown file; an external address is handed to the system.
- A wikilink is found by its file name in every workspace folder; an ambiguous name is refused.
- In a standalone preview (restricted reads), the folder of the document replaces the workspace.
- Only links that scroll into view are checked, so a long document is not resolved all at once.
- The hint never changes where the link goes.
- Hints already known survive an in-place update of the content.
- A link to a missing or blocked target keeps its text and colour; a small warning icon follows it and its tooltip names the problem.
- The setting that allows frontmatter links to files outside the workspace belongs to the frontmatter links use case (StRS-MDOKFSTUDIO-FM-004); links in the page never use it.

### Use case diagram

```mermaid
sequenceDiagram
    actor Reader
    participant Pre as Preview
    participant Host as Extension host
    Pre->>Host: links in view, batches of up to 64
    Host->>Host: classifies and resolves each link
    Host-->>Pre: tooltip, or warning icon
    Reader->>Pre: clicks a link
    Pre->>Host: click
    Host-->>Reader: opens it, hands it to the OS, or warns
```

### Main paths

#### Path S1: See where a link leads and open it

1. A link comes into view
   - SwRS-MDOKFSTUDIO-PREVIEW-054: the page asks the host for the target of its request, and the host answers with its kind and its path or reason
   - Option SwRS-MDOKFSTUDIO-PREVIEW-054 (boundary): the same request twice is asked once
2. The target of the link is known
   - SwRS-MDOKFSTUDIO-PREVIEW-055: the link gets the target as its tooltip, or the reason when it is blocked
   - Option SwRS-MDOKFSTUDIO-PREVIEW-055 (boundary): a missing or blocked target keeps its link and gains a warning icon
3. The tooltip names where the link leads
   - SwRS-MDOKFSTUDIO-PREVIEW-053: the reader clicks the link and the host opens the target
   - Option SwRS-MDOKFSTUDIO-PREVIEW-053 (refusal): the host refuses with a warning
   - Option SwRS-MDOKFSTUDIO-PREVIEW-056 (refusal): a scheme other than http, https or mailto, or an absolute path, is blocked with a reason
4. The target is open
   - SwRS-MDOKFSTUDIO-PREVIEW-057: a relative Markdown link opens only a regular file below a workspace root
   - Option SwRS-MDOKFSTUDIO-PREVIEW-057 (refusal): a path outside every root is blocked
5. The file is open

#### Path S2: Follow an anchor

1. A link comes into view
   - SwRS-MDOKFSTUDIO-PREVIEW-060: the reader follows an anchor, and the page scrolls to the mapped block to the reading line below the band
   - Option SwRS-MDOKFSTUDIO-PREVIEW-060 (refusal): an unknown or stale request does not scroll
2. The heading of the anchor is at the reading line

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-053](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-053.md): A click or Enter on a link is routed to the host and opened or refused with a warning
  - [SwRS-MDOKFSTUDIO-PREVIEW-054](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-054.md): Links in view are looked up in bounded batches
  - [SwRS-MDOKFSTUDIO-PREVIEW-055](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-055.md): A link shows its target kind in a tooltip without changing its target
  - [SwRS-MDOKFSTUDIO-PREVIEW-056](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-056.md): A link is an anchor, external, local or blocked
  - [SwRS-MDOKFSTUDIO-PREVIEW-057](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-057.md): A local link target must be a regular file inside the workspace
  - [SwRS-MDOKFSTUDIO-PREVIEW-058](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-058.md): A wikilink is found by file name, or refused when ambiguous or empty
  - [SwRS-MDOKFSTUDIO-PREVIEW-059](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-059.md): A link fragment selects a source line, block id, label, heading or field
  - [SwRS-MDOKFSTUDIO-PREVIEW-060](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-060.md): An in-page anchor scrolls the page to its target at the reading line
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-004](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-004.md): A page loads local files only from its resource roots
  - [SwRS-MDOKFSTUDIO-TRUST-012](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-012.md): The page accepts only registered host messages addressed to its render
  - [SwRS-MDOKFSTUDIO-TRUST-013](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message is matched to the shown render or document by the gate of its type
<!-- okf:links:end -->
