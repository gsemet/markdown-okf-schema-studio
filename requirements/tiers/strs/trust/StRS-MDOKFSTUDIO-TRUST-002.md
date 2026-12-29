---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-002
uuid: 115057e8-6c8e-4249-9731-0e8986fbdc10
title: A reader sees local images and media only from allowed folders
description: When a reader previews a document that refers to a local image,
  media file or script, Markdown OKF Studio SHALL load it only from the folders
  the preview may read, whatever the spelling of its path.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Load a local image
user_need: A reader needs to preview a Markdown file from anywhere on the disk
  and see the images and media beside it, so that the preview does not read the
  rest of the disk, whether the path uses parent paths, encoding or links.
derived_by:
- SwRS-MDOKFSTUDIO-TRUST-002
- SwRS-MDOKFSTUDIO-TRUST-004
- SwRS-MDOKFSTUDIO-TRUST-008
- SwRS-MDOKFSTUDIO-TRUST-017
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/trust.test.ts
accepted_in_files:
- test/integration/acceptance/trust-security.acceptance.ts
---

## A reader sees local images and media only from allowed folders

### Normative behavior

When a reader previews a document that refers to a local image, media file or script, Markdown OKF
Studio SHALL load it only from the folders the preview may read, whatever the spelling of its path.

### Preserved stakeholder intent

A reader needs to preview a Markdown file from anywhere on the disk and see the images and media
beside it, so that the preview does not read the rest of the disk, whether the path uses parent
paths, encoding or links.

### Rationale and constraints

- The allowed folders are the folder of the document and the resource root of the preview.
- A document of an untrusted workspace follows the same rule: the folder of the document, plus the images of the workspace folder, and nothing wider.
- The frontmatter schema is not searched for such a file (frontmatter-schema scope).
- A missing file is a different outcome from a refused one: it is shown as a missing image or a warning by the rendering scopes.
- For a file outside every workspace folder, the allowed folder is its own folder and nothing else.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant H as Extension host
    participant F as Local image
    W->>P: previews a document with a local image
    P->>H: ask for the image
    alt relative path inside the allowed roots
        H->>F: check an existing regular file
        H-->>P: address of the file
        P-->>W: image shown
    else outside the roots or not a regular file
        H-->>P: refusal with a code
        P-->>W: no image
    end
```

### Main paths

#### Path S1: Load a local image

1. The document refers to a local image
   - SwRS-MDOKFSTUDIO-TRUST-008: the page gets the address of the file only if the reference is a relative path that decodes safely to an existing regular file inside the allowed roots
   - Option SwRS-MDOKFSTUDIO-TRUST-008 (refusal): a reference that leaves the roots or names no regular file is refused with a code
2. The page holds the address of a file inside the allowed roots
   - SwRS-MDOKFSTUDIO-TRUST-004: the webview loads local files only from the resource root of the preview and the bundle folder of the extension
   - Option SwRS-MDOKFSTUDIO-TRUST-004 (refusal): the pending page and the missing-source page allow no local file
3. The image is shown from an allowed folder

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TRUST-002](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-002.md): A restricted-reads preview reads includes from its own folder only
  - [SwRS-MDOKFSTUDIO-TRUST-004](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-004.md): A page loads local files only from its resource roots
  - [SwRS-MDOKFSTUDIO-TRUST-008](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-008.md): A resource reference resolves only to an existing file inside a root
  - [SwRS-MDOKFSTUDIO-TRUST-017](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-017.md): A restricted-reads preview shows the images of its folders
<!-- okf:links:end -->
