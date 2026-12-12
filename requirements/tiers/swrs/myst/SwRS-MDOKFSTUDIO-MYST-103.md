---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-103
uuid: bac5b09a-cb06-4454-b75d-ca211357df44
title: A standalone page typesets maths with fonts held in the page
description: When a standalone page holds a typeset formula, the Studio SHALL
  put the KaTeX stylesheet into the page as one inline style whose fonts are
  data URIs, so that the formula is drawn with the KaTeX fonts and nothing is
  requested.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-006
scenarios:
- id: S1
  title: Formulas are typeset with fonts held in the page
- id: S2
  title: A document without a formula asks for no KaTeX asset
- id: S3
  title: A host without the KaTeX asset
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/pageBuildEntry.ts
- src/core/render/mathRenderer.ts
tested_in_files:
- test/embed/loading.test.ts
- test/embed/rendering.test.ts
- test/page/standaloneEnginesInChromium.test.ts
- test/session/standalonePage.test.ts
default_owner_email: gaetan@xeberon.net
---

## A standalone page typesets maths with fonts held in the page

### Normative behavior

When a standalone page holds a typeset formula, the Studio SHALL put the KaTeX stylesheet into the page as one inline style whose fonts are data URIs, so that the formula is drawn with the KaTeX fonts and nothing is requested.

### Scenario S1 (nominal): Formulas are typeset with fonts held in the page

- GIVEN a standalone page whose document holds a formula, in a frame with `sandbox="allow-scripts"` only
- WHEN the page loads with the `katex` asset
- THEN the formula is typeset, the KaTeX font faces it uses load from `data:` URLs, and the frame sends no request

### Scenario S2 (boundary): A document without a formula asks for no KaTeX asset

- GIVEN a document with no formula
- WHEN its standalone page is built
- THEN the page holds no KaTeX placeholder

### Scenario S3 (boundary): A host without the KaTeX asset

- GIVEN a document with a formula and a host that lacks the `katex` asset
- WHEN the page is assembled
- THEN the page holds no KaTeX style sheet and no placeholder, and the rest of the page is unchanged

### Verification notes

- Method: test/session/standalonePage.test.ts (placeholders and assembly)
- Method: test/page/standaloneEnginesInChromium.test.ts (a formula in the frame: the faces `document.fonts` reports loaded, no violation allowed)
- Criteria: no `url(` of the asset names a file; no request.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-006](../../strs/myst/StRS-MDOKFSTUDIO-MYST-006.md): Maths is typeset offline and bad formulas stay readable
<!-- okf:links:end -->
