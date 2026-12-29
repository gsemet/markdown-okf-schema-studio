---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-022
uuid: a933f928-e0c2-4113-8320-a510980b0321
title: A document sanitized in chunks gives the same page as whole
description: When Markdown OKF Studio sanitizes a document from cached chunks,
  Markdown OKF Studio SHALL give the same page text as the whole-document
  sanitizer, sanitizing with the whole page any chunk that cannot be proven
  independent.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-003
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
- src/core/security/likelyResourceRequests.ts
- src/session/webview.ts
tested_in_files:
- test/core/security/incrementalSanitizeAttacks.test.ts
- test/core/security/incrementalSanitizeCorpus.test.ts
- test/core/security/incrementalSanitizeKey.test.ts
- test/security/mystCommentEscape.test.ts
- test/session/webview.chunkedContent.test.ts
default_owner_email: gaetan@xeberon.net
---

## A document sanitized in chunks gives the same page as whole

### Normative behavior

When Markdown OKF Studio sanitizes a document from cached chunks, Markdown OKF Studio SHALL give the same page text
as the whole-document sanitizer, sanitizing with the whole page any chunk that cannot be proven
independent.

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
| a cached chunk that names a file, and the file is added or removed on disk | the policy checks the request again, and the page shows the new state of the file |
| a cached chunk whose file was removed, or a chunked pass given up after some chunks | each refusal is reported once, as by the whole-page sanitizer |

### Scenario S3 (boundary): A chunk that is not self-contained goes to the whole-page sanitizer

| Input | Outcome |
| --- | --- |
| a chunk that ends inside an open element, comment, attribute or character reference | no chunked page; the whole page is sanitized |
| a chunk nested deeper than the fragment depth bound | no chunked page; the whole page is sanitized |
| a chunk that holds only stray closing tags, a row outside a table or a cell outside a row | the chunked page equals the whole page |

### Verification notes

- Method: test/core/security/incrementalSanitizeCorpus.test.ts (a corpus of documents at three positions, cold, edited and undone), test/core/security/incrementalSanitizeAttacks.test.ts (script-injection families in a chunk), test/core/security/incrementalSanitizeKey.test.ts (the cache key, policy re-check, depth and unbalanced chunks).
- Criteria: byte equality of the chunked page and the whole page, also when the host keeps the page as its parts (shell, chunks, blank runs) and puts the text together only when it is read: the text put together equals the page text of the same render (test/core/preview/pageParts.test.ts).
- Criteria: The cache does not answer for a chunk when the resource or navigation policy answers differ from the ones it recorded. A chunk is not independent when it is unbalanced, nested past the depth bound, holds document-level tags or table styles.
- Criteria: Whether a chunk holds a document-level tag is kept by the key of the chunk, so an unchanged chunk is not read again; the answer says nothing of the policy. The list of the files a chunk asks for is kept too (SwRS-MDOKFSTUDIO-WORK-015, S21), and each request of the list is checked at each render.
- Method (S2, a file added or removed, and each refusal reported once): test/session/webview.chunkedContent.test.ts.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-003](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-003.md): A reader or reviewer previews any document without running its code
<!-- okf:links:end -->
