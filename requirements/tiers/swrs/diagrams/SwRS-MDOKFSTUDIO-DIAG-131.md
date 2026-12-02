---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-131
uuid: a88d7194-5a2c-4473-8276-92a7166954fd
title: The Excalidraw engine draws with bundled fonts and no request, worker or
  WebAssembly
description: When the page draws an Excalidraw scene, the page SHALL build an
  SVG picture with the fonts of the scene embedded from the extension bundle,
  without a script, a request, a worker or a WebAssembly module outside the
  content security policy of the page.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-016
scenarios:
- id: S1
  title: A scene is drawn as an SVG picture with its fonts embedded
- id: S2
  title: Nothing leaves the page and nothing runs
- id: S3
  title: The script is a classic bundle with its licences
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/excalidraw-bundle.mjs
- scripts/page-bundle.mjs
- src/page/modules/excalidrawBundle.markers.ts
- src/page/modules/excalidrawPlatform.ts
- src/page/modules/excalidrawPreview.ts
- src/page/modules/excalidrawScene.ts
tested_in_files:
- test/build/bundleSplit.test.ts
- test/page/excalidrawCsp.test.ts
- test/page/excalidrawExport.test.ts
- test/page/excalidrawPage.test.ts
- test/page/modules/excalidrawScene.test.ts
- test/security/builtPackage.test.ts
- test/visual/excalidrawScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The Excalidraw engine draws with bundled fonts and no request, worker or WebAssembly

### Normative behavior

When the page draws an Excalidraw scene, the page SHALL build an SVG picture with the fonts of the scene embedded from the extension bundle, without a script, a request, a worker or a WebAssembly module outside the content security policy of the page.

### Scenario S1 (nominal): A scene is drawn as an SVG picture with its fonts embedded

- GIVEN a page holding an Excalidraw figure whose scene has text in Excalifont and in Cascadia
- WHEN the page draws it
- THEN the figure shows an `img` whose source is a `data:image/svg+xml` URL
- AND the SVG holds one `@font-face` rule per file of each family the scene uses, with a `data:font/woff2` source taken from the extension bundle
- AND the text is drawn in those fonts: the picture differs from the same scene drawn without the font rules

### Scenario S2 (boundary): Nothing leaves the page and nothing runs

| While a scene draws | Outcome |
| --- | --- |
| content security policy | no violation is reported |
| network | no request is made |
| script, worker, WebAssembly | no `Worker` and no WebAssembly module is created; the scene text is read as JSON and never evaluated |
| images of the scene | only entries of `files` whose `dataURL` is a `data:image/` PNG, JPEG, GIF, WebP or SVG URL are kept |
| fonts outside the bundle | the CJK font and the editor's interface font are not bundled: such text uses the system font of the viewer |

### Scenario S3 (nominal): The script is a classic bundle with its licences

- GIVEN the built extension
- WHEN the bundle folder is read
- THEN `out/bundle/excalidrawPreview.js` is one classic script of at most 3 MB, holding no Mermaid, no locale file, no font subsetting module and no web service configuration of excalidraw.com
- AND `out/bundle/excalidraw/LICENSE` holds the licences of Excalidraw, React, React DOM and the bundled fonts

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-129: the script loads only with an Excalidraw figure
- SwRS-MDOKFSTUDIO-DIAG-132: the theme of the drawing

### Verification notes

- Method: test/page/excalidrawCsp.test.ts (the built bundle in Chromium under the real policy: violations, requests, Worker and WebAssembly spies, the pixel comparison of fonts)
- Method: test/page/excalidrawPage.test.ts (the page's own FontFace and setAttribute are back after a drawing, an overlapping one and one that throws), test/page/excalidrawExport.test.ts (the HTML export keeps the drawn picture)
- Method: test/visual (the diagrams scenarios v23 and v24: the drawing's fonts in the picture)
- Method: test/page/modules/excalidrawScene.test.ts (the scene reading, the pictures kept, the font rules)
- Method: test/build/bundleSplit.test.ts (size budget, stubbed modules, licence file)
- Criteria: no violation, no request, no worker; the drawn pixels differ with and without the embedded fonts.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-016](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-016.md): A writer reads an Excalidraw drawing in the page
<!-- okf:links:end -->
