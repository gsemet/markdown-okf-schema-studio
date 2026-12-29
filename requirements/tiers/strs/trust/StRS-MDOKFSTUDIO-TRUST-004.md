---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-004
uuid: 986a38ee-650c-4d62-8057-2d815701d933
title: A writer sees only checked, current page and host messages applied
description: When the preview page and the extension host exchange a message,
  Markdown OKF Studio SHALL check a request before anything changes and apply no
  message to another document or to a render other than the one it was made for.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: The page asks the host to act
- id: S2
  title: The host answers the page
user_need: A reader or writer needs what the preview page asks of the extension
  to be checked before any file or setting changes, so that no answer, edit,
  move or request meant for another document or for an older version of the page
  lands in the current document.
derived_by:
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-012
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-TRUST-015
- SwRS-MDOKFSTUDIO-TRUST-016
- SwRS-MDOKFSTUDIO-TRUST-019
- SwRS-MDOKFSTUDIO-TRUST-025
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/trust.test.ts
accepted_in_files:
- test/integration/acceptance/trust-security.acceptance.ts
---

## A writer sees only checked, current page and host messages applied

### Normative behavior

When the preview page and the extension host exchange a message, Markdown OKF Studio SHALL check a
request before anything changes and apply no message to another document or to a render other than
the one it was made for.

### Preserved stakeholder intent

A reader or writer needs what the preview page asks of the extension to be checked before any file
or setting changes, so that no answer, edit, move or request meant for another document or for an
older version of the page lands in the current document.

### Rationale and constraints

- What an invalid request causes (a value that is not a registered message is ignored without a visible change) is specified in SwRS-MDOKFSTUDIO-TRUST-011.
- The bounds of each request kind are specified with the feature that sends it, except the fields every message and every state message share.
- An answer is addressed by the document, the revision and the render request, or by an identifier of its own.
- A save or cancel from an older page is answered with an error instead of being dropped (block-editing and frontmatter-editing scopes).

### Use case diagram

```mermaid
sequenceDiagram
    participant P as Preview page
    participant H as Extension host
    P->>H: message
    alt registered type with a valid envelope
        H->>H: match the render or document the host holds
        H-->>P: handled, or answered as out of date
    else anything else
        H-->>P: ignored without a visible change
    end
    H->>P: content patch
    alt registered type, addressed to the page, within bounds
        P->>P: patch accepted
    else out of bounds
        P->>P: patch not accepted
    end
```

### Main paths

#### Path S1: The page asks the host to act

1. The page sends a message to the host
   - SwRS-MDOKFSTUDIO-TRUST-011: the host hands the value to a handler only if it is a registered message type with a valid envelope
   - Option SwRS-MDOKFSTUDIO-TRUST-011 (refusal): a value that is not a registered message is ignored without a visible change
2. The message is a registered one
   - SwRS-MDOKFSTUDIO-TRUST-013: the host passes it to the handler of its type after it matches the render or document the host holds
   - Option SwRS-MDOKFSTUDIO-TRUST-013 (refusal): an older render is answered as out of date, and a foreign render is dropped
3. The message reaches the handler of its type

#### Path S2: The host answers the page

1. The page receives a window message event
   - SwRS-MDOKFSTUDIO-TRUST-025: the page hands the value to the host message filter only if the event comes from the frame that hosts it, a same-origin sender or the page itself
   - Option SwRS-MDOKFSTUDIO-TRUST-025 (refusal): a message posted by any other window or frame is dropped
2. The page receives a message from the host
   - SwRS-MDOKFSTUDIO-TRUST-012: the page treats it as a host message only if its type is registered and it is addressed to the page
3. The page accepts a host message
   - SwRS-MDOKFSTUDIO-TRUST-012: a content patch within its bounds is accepted
   - Option SwRS-MDOKFSTUDIO-TRUST-012 (refusal): a patch out of bounds is not accepted
4. The content patch is accepted

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
  - [SwRS-MDOKFSTUDIO-TRUST-012](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-012.md): The page accepts only registered host messages for its render
  - [SwRS-MDOKFSTUDIO-TRUST-013](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
  - [SwRS-MDOKFSTUDIO-TRUST-015](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-015.md): The host accepts a warning banner close with a bounded key only
  - [SwRS-MDOKFSTUDIO-TRUST-016](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
  - [SwRS-MDOKFSTUDIO-TRUST-019](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-019.md): A framed page talks to its parent frame only
  - [SwRS-MDOKFSTUDIO-TRUST-025](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-025.md): The page drops window messages from a foreign sender
<!-- okf:links:end -->
