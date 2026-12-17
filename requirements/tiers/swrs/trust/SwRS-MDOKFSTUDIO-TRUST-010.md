---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-010
uuid: 141f2370-4247-4f1f-a75e-0fefc6d917d6
title: The sanitizer keeps safe links and routes or removes the others
description: When Markdown OKF Studio sanitizes a link, Markdown OKF Studio
  SHALL keep an anchor or an http, https, mailto or xmpp address, route a
  relative or wiki request through the host, and remove the address of a blocked
  request and any linked stylesheet.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-003
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-TRUST-024
scenarios:
- id: S1
  title: Anchor and external addresses
- id: S2
  title: Relative and wiki links are routed by the host
- id: S3
  title: Blocked links
- id: S4
  title: Linked stylesheet
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/security/html-sanitizer.ts
- src/session/webview.ts
tested_in_files:
- test/security/trustReq.pageBuild.requirements.test.ts
- test/security/trustReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The sanitizer keeps safe links and routes or removes the others

### Normative behavior

When Markdown OKF Studio sanitizes a link, Markdown OKF Studio SHALL keep an anchor or an http, https, mailto or xmpp
address, route a relative or wiki request through the host, and remove the address of a blocked
request and any linked stylesheet.

### Scenario S1 (nominal): Anchor and external addresses

| Input | Outcome |
| --- | --- |
| a link with href #section | the href is #section and data-sphinx-preview-navigation holds #section |
| https://example.test/docs | the address is kept as the href, with the original request in data-sphinx-preview-navigation |
| mailto:docs@example.test | the address is kept as the href, with the original request in data-sphinx-preview-navigation |
| xmpp:docs@example.test | the address is kept as the href, with the original request in data-sphinx-preview-navigation |

### Scenario S2 (nominal): Relative and wiki links are routed by the host

| Input | Outcome |
| --- | --- |
| a link with href chapter-two.md | the href is # and data-sphinx-preview-navigation is chapter-two.md |
| a link whose request is wiki:Some Page | the href is # and the request is kept in data-sphinx-preview-navigation |

### Scenario S3 (refusal): Blocked links

| Input | Outcome |
| --- | --- |
| a link with href javascript:alert(1) | no href remains; the request is only in data-sphinx-preview-navigation; the diagnostic blocked-navigation is recorded (message Removed navigation outside the preview policy.) |
| a link with href # followed by a space | no href remains; the diagnostic blocked-navigation is recorded |
| an xlink:href the link rules block (an SVG link) | no href remains; the request is only in data-sphinx-preview-navigation, as for an HTML link; the diagnostic blocked-navigation is recorded |
| an xlink:href the link rules allow (an SVG link) | the address is kept and the request is in data-sphinx-preview-navigation; the host routes the click, as for an HTML link |

### Scenario S4 (boundary): Linked stylesheet

| Input | Outcome |
| --- | --- |
| a link element for theme.css inside the roots | the element is removed; the page build records the diagnostic blocked-stylesheet (message Ignored a linked stylesheet; the preview supplies its own theme.) |
| a link element for a file outside the roots | the element is removed with the diagnostic blocked-stylesheet (message Removed a stylesheet outside staged output.) |

### Verification notes

- Method: Unit test test/security/trustReq.requirements.test.ts (an anchor or external link keeps its address and the original request; each removal or rewrite is recorded with its code, message and value) covers the anchor and external links, built with buildPreviewWebviewHtml in src/session/webview.ts, which classifies the reference with classifyPreviewReference, and the diagnostics returned for the iframe and the refused image, which updatePreview in src/session/features/rendering.ts stores on the record of the page.
- Method: Unit test test/security/html-policy.test.ts (keeps deferred relative navigation inert and host-routable; rewrites local resources and removes active HTML content) covers the relative link, javascript: and the stylesheet rewrite. The host diagnostic is untested. The policy method resolveNavigation is covered by test/security/resource-policy.test.ts (allows only explicit navigation schemes).
- Method: Unit test test/security/trustReq.pageBuild.requirements.test.ts (a wiki link is routed by the host, a bad anchor and javascript: lose their href with blocked-navigation; an SVG xlink:href is treated like an HTML link: a blocked one loses its address, an allowed one keeps it, both keep the request in data-sphinx-preview-navigation; a linked stylesheet is removed: inside the roots it is ignored, outside it is refused, each with blocked-stylesheet) covers the wiki case, the bad anchor, the xlink:href cases (the parser names the attribute href, so an SVG link follows the same rule as an HTML link), the code blocked-navigation with its message and value, and the two stylesheet removals with their messages.
- Criteria: An anchor or external link has the data-sphinx-preview-navigation attribute. A relative or wiki link never navigates by itself; the host follows it after checking it again. No sanitized link holds a blocked address in an href, and no link element of the sanitized page points outside the roots.
- Criteria: A relative or wiki request becomes the href # that the host routes from data-sphinx-preview-navigation. A blocked request gets the reason in its title when it has none. A linked stylesheet inside the roots records a diagnostic that it is ignored.
- Criteria: The record of each removal is SwRS-MDOKFSTUDIO-TRUST-024.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-024: the sanitizer records each removal without alerting the reader
- SwRS-MDOKFSTUDIO-PREVIEW-056: a link is an anchor (at least one character after the hash and no space, hash or question mark), external, local or blocked; other schemes are blocked
- SwRS-MDOKFSTUDIO-PREVIEW-057: a relative link must stay below a workspace root
- SwRS-MDOKFSTUDIO-TRUST-009: the other removals of the sanitizer
- SwRS-MDOKFSTUDIO-PREVIEW-012: raw HTML outside the subset is dropped

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-003](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-003.md): A reader or reviewer previews any document without running its code
- Relates to:
  - [SwRS-MDOKFSTUDIO-TRUST-024](SwRS-MDOKFSTUDIO-TRUST-024.md): The sanitizer records each removal without alerting the reader
<!-- okf:links:end -->
