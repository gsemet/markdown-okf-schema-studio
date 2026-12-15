---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-104
uuid: a933f928-e0c2-4113-8320-a510980b0321
title: A document sanitized in chunks gives the same page as the same document
  sanitized whole
description: The sanitized page built from cached chunks SHALL be the same text
  as the page the whole-document sanitizer builds from the same rendered HTML,
  and any chunk that cannot be proven independent SHALL be sanitized with the
  whole page.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
scenarios:
- id: S1
  title: Chunked and whole sanitization give the same page
- id: S2
  title: A cached chunk is checked again against the current policy
- id: S3
  title: A chunk that is not self-contained goes to the whole-page sanitizer
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/attributeShift.ts
- src/core/security/fragmentDepth.ts
- src/core/security/incrementalSanitize.ts
tested_in_files:
- test/core/security/incrementalSanitizeAttacks.test.ts
- test/core/security/incrementalSanitizeCorpus.test.ts
- test/core/security/incrementalSanitizeKey.test.ts
default_owner_email: gaetan@xeberon.net
---

## A document sanitized in chunks gives the same page as the same document sanitized whole

### Normative behavior

The sanitized page built from cached chunks SHALL be the same text as the page the whole-document sanitizer builds from the same rendered HTML. The cache SHALL NOT answer for a chunk when the resource or navigation policy answers differ from the ones it recorded, and any chunk that cannot be proven independent (unbalanced, nested past the depth bound, document-level tags, table styles) SHALL be sanitized with the whole page.

### Scenario S1 (nominal): Chunked and whole sanitization give the same page

| Input | Outcome |
| --- | --- |
| a large document cut in chunks, sanitized cold, then after an edit with warm chunks, then after the edit is undone | each page equals the whole-document page |
| text in a chunk that looks like a line position or a block identifier | the text is unchanged; only attributes are renumbered when a chunk moves |
| the nine known script-injection families placed in a chunk | the chunked page equals the whole page |

### Scenario S2 (refusal): A cached chunk is checked again against the current policy

| Input | Outcome |
| --- | --- |
| a cached chunk with a link, and the navigation policy answers another way | the chunk is sanitized again |
| a cached chunk with a resource, and the resource resolver answers another way | the chunk is sanitized again |
| the same chunk text with another output root, source file or document id | the chunk is sanitized again |

### Scenario S3 (boundary): A chunk that is not self-contained goes to the whole-page sanitizer

| Input | Outcome |
| --- | --- |
| a chunk that ends inside an open element, comment, attribute or character reference | no chunked page; the whole page is sanitized |
| a chunk nested deeper than the fragment depth bound | no chunked page; the whole page is sanitized |
| a chunk that holds only stray closing tags, a row outside a table or a cell outside a row | the chunked page equals the whole page |

### Verification notes

- Method: test/core/security/incrementalSanitizeCorpus.test.ts (a corpus of documents at three positions, cold, edited and undone), test/core/security/incrementalSanitizeAttacks.test.ts (script-injection families in a chunk), test/core/security/incrementalSanitizeKey.test.ts (the cache key, policy re-check, depth and unbalanced chunks).
- Criteria: byte equality of the chunked page and the whole page.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-006.md): The preview runs no foreign code and unsafe HTML is made inert
<!-- okf:links:end -->
