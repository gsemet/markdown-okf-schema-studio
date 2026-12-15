---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-006
uuid: 08f067df-3fff-406c-83d1-b9557623dfad
title: The preview runs no foreign code and unsafe HTML is made inert
description: When a reader previews any document, the Studio SHALL keep the
  preview page from running scripts the Studio did not write, from loading
  anything from the network and from reading files outside the allowed folders,
  running no script that an untrusted workspace document carries and removing or
  neutralising unsafe raw HTML before the page shows it.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Preview a document that carries scripts and unsafe HTML
user_need: As a reader, and as a reviewer of an untrusted repository, I open any
  Markdown file, even one with hostile HTML, knowing that its preview cannot run
  its code, call out to the network or read my other files.
derived_by:
- SwRS-MDOKFSTUDIO-CORE-013
- SwRS-MDOKFSTUDIO-TRUST-007
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-012
- SwRS-MDOKFSTUDIO-TRUST-022
- SwRS-MDOKFSTUDIO-TRUST-036
- SwRS-MDOKFSTUDIO-TRUST-042
- SwRS-MDOKFSTUDIO-TRUST-050
- SwRS-MDOKFSTUDIO-TRUST-096
- SwRS-MDOKFSTUDIO-TRUST-102
- SwRS-MDOKFSTUDIO-TRUST-104
default_owner_email: gaetan@xeberon.net
---

## The preview runs no foreign code and unsafe HTML is made inert

### Normative behavior

When a reader previews any document, the Studio SHALL keep the preview page from running scripts the Studio did not write, from loading anything from the network and from reading files outside the allowed folders, running no script that an untrusted workspace document carries and removing or neutralising unsafe raw HTML before the page shows it.

### Preserved stakeholder intent

As a reader, and as a reviewer of an untrusted repository, I open any Markdown file, even one with hostile HTML, knowing that its preview cannot run its code, call out to the network or read my other files.

### Rationale and constraints

- The page is protected by a content security policy with a one-time token and by the folders the page may load from.
- The token is drawn again for every page and shared by every script and style the Studio writes.
- The PlantUML jar, the schema search and the Problems entries are limited in Restricted Mode by the diagrams, frontmatter-schema and myst scopes.
- Raw HTML with scripts, frames, event handlers, styles or unsafe links is removed or neutralised before the page shows it.
- Only a small subset of raw HTML is rendered at all (rendering-core and gfm scopes); this record covers what the page-building step does to the HTML that remains.
- The step removes known dangerous elements and attributes and rewrites links and resource addresses; it does not keep a short list of allowed elements.

### Use case diagram

```mermaid
sequenceDiagram
    actor R as Reader
    participant H as Extension host
    participant S as Sanitizer
    participant P as Preview page
    R->>H: opens a document with scripts and unsafe HTML
    H->>S: raw HTML of the document
    S-->>H: scripts, frames, forms and event handlers removed
    H->>P: inert page under a strict content policy
    P-->>R: the document shows with no foreign code and no network load
```

### Main paths

#### Path S1: Preview a document that carries scripts and unsafe HTML

1. A document carries a script and raw HTML
   - SwRS-MDOKFSTUDIO-TRUST-011: the sanitizer removes every script element of the document, inline or with a source
   - Option SwRS-MDOKFSTUDIO-TRUST-011 (refusal): an inline script and a nonce attribute written by the document are removed
2. The scripts of the document are gone
   - SwRS-MDOKFSTUDIO-TRUST-036: the sanitizer removes the embed, iframe, form, object and style elements and the on* attributes
3. The raw HTML is inert
   - SwRS-MDOKFSTUDIO-TRUST-012: the page policy sets the default source and the connect source to none and keeps no wildcard, unsafe-inline or unsafe-eval source
4. The page shows the document with no foreign code and no network load

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-CORE-013](../../swrs/rendering-core/SwRS-MDOKFSTUDIO-CORE-013.md): Includes are bounded by depth, budget, size and allowed roots
  - [SwRS-MDOKFSTUDIO-TRUST-007](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-007.md): A page loads local files only from its resource roots
  - [SwRS-MDOKFSTUDIO-TRUST-011](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-011.md): No script of a document reaches the preview
  - [SwRS-MDOKFSTUDIO-TRUST-012](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-012.md): Every page carries a deny-by-default content security policy
  - [SwRS-MDOKFSTUDIO-TRUST-022](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-022.md): Each page gets a fresh nonce that every extension script and style carries
  - [SwRS-MDOKFSTUDIO-TRUST-036](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-036.md): The sanitizer removes active content and keeps the rest
  - [SwRS-MDOKFSTUDIO-TRUST-042](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-042.md): The sanitizer rewrites links and records each removal
  - [SwRS-MDOKFSTUDIO-TRUST-050](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-050.md): The sanitizer adds source-mapping attributes to mapped elements
  - [SwRS-MDOKFSTUDIO-TRUST-096](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-096.md): A standalone page holds all it runs as inline text under its own policy
  - [SwRS-MDOKFSTUDIO-TRUST-102](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-102.md): A repository's settings cannot turn on the Java engine, pick its program or widen the link roots
  - [SwRS-MDOKFSTUDIO-TRUST-104](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-104.md): A document sanitized in chunks gives the same page as the same document sanitized whole
<!-- okf:links:end -->
