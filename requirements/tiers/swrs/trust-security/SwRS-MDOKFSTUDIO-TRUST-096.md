---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-096
uuid: bbe36797-5a0d-4364-8d11-c84785f9f5e8
title: A standalone page holds all it runs as inline text under its own policy
description: When the asset resolver of a preview asks for inline bundles, the
  Studio SHALL build a page that names no bundle file by URL, takes each file it
  runs or styles itself with as text in a script or style element carrying the
  page's nonce, and carries, as its status pages do, a Content-Security-Policy
  that names no host source.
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
  title: The assembled page runs in a sandboxed frame and loads nothing by URL
- id: S2
  title: Inline mode is taken before a bundle URL, and the policy names no host
    source
- id: S3
  title: A status page of an inline resolver is a standalone page
- id: S4
  title: An asset the host does not have leaves no element
- id: S5
  title: The text of an asset cannot end its element
- id: S6
  title: The VS Code page and package are unchanged
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/standalonePage.ts
- src/core/security/csp.ts
- src/session/webview.ts
tested_in_files:
- test/embed/rendering.test.ts
- test/page/standaloneEnginesInChromium.test.ts
- test/page/standaloneFrameInChromium.test.ts
- test/security/package-contract.test.ts
- test/session/standalonePage.test.ts
default_owner_email: gaetan@xeberon.net
---

## A standalone page holds all it runs as inline text under its own policy

### Normative behavior

When the asset resolver of a preview asks for inline bundles, the Studio SHALL build a page that names no bundle file by URL, takes each file it runs or styles itself with as text in a script or style element carrying the page's nonce, and carries, as its status pages do, a Content-Security-Policy that names no host source.

### Scenario S1 (nominal): The assembled page runs in a sandboxed frame and loads nothing by URL

- GIVEN a page built in inline mode, assembled with the built assets and given as `srcdoc` to a frame with `sandbox="allow-scripts"` only, in a parent page whose own policy allows inline scripts and styles
- WHEN the frame loads
- THEN the page runtime boots and sends its ready message, the frame sends no request, and the browser reports no violation of the policy that the same page does not report in VS Code (the style attributes Mermaid and PlantUML set while they draw)
- AND the page runtime runs before the engines, so that it receives what an engine tells it

### Scenario S2 (nominal): Inline mode is taken before a bundle URL, and the policy names no host source

- GIVEN an asset resolver with inline bundles that also returns a URL for a bundle file
- WHEN the preview page is built
- THEN each place that names a bundle file holds an inert placeholder with the page's nonce and the marker attribute of the element it replaces, and no `src`, `href` or `url(` names a bundle file
- AND the policy allows scripts and styles by nonce only, fonts as `data:` URLs only, images and media as `data:` URLs and the origins the resolver gives, and no connection, frame, object, worker, base or form

### Scenario S3 (boundary): A status page of an inline resolver is a standalone page

- GIVEN a preview whose asset resolver has inline bundles
- WHEN the Studio shows a status page (render pending, source missing)
- THEN the status page carries the standalone policy, and loads in the sandboxed frame with no violation

### Scenario S4 (boundary): An asset the host does not have leaves no element

- GIVEN a page with placeholders and a host that lacks one of the assets they name
- WHEN the page is assembled
- THEN that placeholder leaves no element, the others are replaced, and no placeholder is left

### Scenario S5 (boundary): The text of an asset cannot end its element

- GIVEN an asset or a saved state whose text holds `</script`, `</style`, `<!--` before `<script`, `</head>` or `$&`
- WHEN the page is assembled
- THEN each element holds the text of its asset, and a script means what it meant before

### Scenario S6 (boundary): The VS Code page and package are unchanged

- GIVEN an asset resolver without inline mode, and the repository's `.vscodeignore`
- WHEN the preview page is built and the package is made
- THEN the page holds no placeholder and no page-state element and loads the bundle files by their URLs, under the policy of SwRS-MDOKFSTUDIO-TRUST-012
- AND the package leaves out `out/embed/**`

### Verification notes

- Method: test/session/standalonePage.test.ts (the builder, the status pages, the assembler)
- Method: test/page/standaloneEnginesInChromium.test.ts (one document per engine, built assets in a sandboxed `srcdoc` frame in headless Chromium: requests, violations)
- Method: test/page/standaloneFrameInChromium.test.ts (the status page, a missing asset, the ready message)
- Method: test/security/package-contract.test.ts (`.vscodeignore`)
- Criteria: no request in any run, and no violation but the style ones of Mermaid and PlantUML, which a VS Code page logs as well (its policy has the same `style-src`); the test of each of those two engines allows them and no other test does (Vega, Excalidraw, draw.io, KaTeX and the status page run with none allowed). The one `unload` line of the link checker is a known console line of a frame (`src/page/modules/linkNavigation.ts`).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-006.md): The preview runs no foreign code and unsafe HTML is made inert
<!-- okf:links:end -->
