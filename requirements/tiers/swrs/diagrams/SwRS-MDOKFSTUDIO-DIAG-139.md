---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-139
uuid: 30340cbf-deab-475e-94a7-f05ef8ce4799
title: The draw.io engine draws with its bundled shapes and stencils, no
  request, no violation, nothing from the file run
description: When the page draws a draw.io diagram, the draw.io engine SHALL
  draw it from the shapes and stencils bundled in the extension, with no
  request, no content security policy violation and no code or markup of the
  file run.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-018
scenarios:
- id: S1
  title: The page draws under its own policy, requests nothing and runs nothing
- id: S2
  title: The vendored viewer is shipped unedited and loads only with a figure
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/drawioBundle.markers.ts
- src/page/modules/drawioPreview.ts
- src/page/modules/drawioPrologue.ts
tested_in_files:
- test/build/bundleSplit.test.ts
- test/build/drawioBundle.test.ts
- test/page/drawioCsp.test.ts
- test/security/builtPackage.test.ts
default_owner_email: gaetan@xeberon.net
---

## The draw.io engine draws with its bundled shapes and stencils, no request, no violation, nothing from the file run

### Normative behavior

When the page draws a draw.io diagram, the draw.io engine SHALL draw it from the shapes and stencils bundled in the extension, with no request, no content security policy violation and no code or markup of the file run.

### Scenario S1 (nominal): The page draws under its own policy, requests nothing and runs nothing

- GIVEN a page whose Content Security Policy has no `unsafe-inline`, no `unsafe-eval`, no WebAssembly, `worker-src 'none'` and `connect-src 'none'`, and diagrams that use the standard shapes, stencils (a shape of a set), an inline image, an HTML label and a link
- WHEN the draw.io drawer draws them
- THEN the page makes no request, reports no policy violation and no page error, and the pictures are drawn with their shapes and stencils
- AND no script, event handler or `javascript:` URL of the file runs (a label carrying one is drawn as inert text or markup, with the handler and the URL removed), and no style element is added to the page
- AND the names the bundle adds to the window overwrite none that the page runtime or another bundle defined

| Lever of the drawer | Effect |
| --- | --- |
| a structure check before the engine reads the text | a text that is not well-formed XML is refused with its reason, so the engine's own error document (which carries an inline style) is never built |
| the engine's requests for a stencil file | none: the stencils are bundled |
| mathematical typesetting | off |
| an image, a link or a font of the file that points to a web address | not requested |

### Scenario S2 (boundary): The vendored viewer is shipped unedited and loads only with a figure

| Rule | Outcome |
| --- | --- |
| `vendor/drawio/` holds `viewer-static.min.js`, `stencils.min.js` and the Apache 2.0 `LICENSE` of one draw.io release | `SOURCE.json` records the repository, the tag, the commit, and the size and sha256 of each file |
| a vendored file differs from `SOURCE.json` (any file, any change) | the build stops with a message that names the file |
| the bundle `drawioPreview.js` | the prologue, the two viewer files verbatim in their order (never passed through the bundler), then the drawer; no top-level `"use strict"` makes the vendored code strict |
| the common page bundle | holds nothing of the viewer |
| the package | carries the bundle and the licences of the viewer and of the libraries inside it (`out/bundle/drawio/LICENSE`), and leaves `vendor/` out |

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-129: the script loads only on a page that holds a draw.io figure
- SwRS-MDOKFSTUDIO-DIAG-131: the same rules for the Excalidraw bundle

### Verification notes

- Method: test/page/drawioCsp.test.ts (the page's real policy in headless Chromium with the built drawer: requests, violations, page errors, the names added to the window, the dark and light pictures in pixels)
- Method: test/build/drawioBundle.test.ts, test/build/bundleSplit.test.ts, test/security/builtPackage.test.ts (the vendored files against `SOURCE.json`, the bundle layout and budget, the licences in the package)
- Criteria: no request and no violation in any run; the bundle holds the vendored bytes exactly.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-018](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-018.md): A writer reads a draw.io diagram in the page
<!-- okf:links:end -->
