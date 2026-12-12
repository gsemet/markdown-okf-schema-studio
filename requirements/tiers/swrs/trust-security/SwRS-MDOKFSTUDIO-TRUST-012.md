---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-012
uuid: 53737f49-42b2-488c-a353-a480a43b3973
title: Every page carries a deny-by-default content security policy
description: When the extension builds the policy of a page, it SHALL set its
  default source to none and open only the named kinds of source of the policy
  table (scripts with the page nonce alone, styles from the webview source or
  with the page nonce, images from the webview source and data URIs, fonts and
  media from the webview source), set connect, frame, object and worker sources,
  the base address and form action to none, put no bare wildcard source,
  unsafe-inline or unsafe-eval in it, and place it as the first meta of the head
  in place of any policy of the document.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
depends_on: []
scenarios:
- id: S1
  title: Rendered page starts from none
- id: S2
  title: Directive table
- id: S3
  title: No wildcard, unsafe-inline or unsafe-eval
- id: S4
  title: The policy of the document is replaced
- id: S5
  title: Status page
- id: S6
  title: An attribute value cannot move or remove the policy
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/security/csp.ts
- src/core/security/html-sanitizer.ts
- src/session/webview.ts
tested_in_files:
- test/page/chartCsp.test.ts
- test/security/cspInjection.test.ts
- test/security/html-policy.test.ts
- test/security/trustReq.pageBuild.requirements.test.ts
- test/security/trustReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Every page carries a deny-by-default content security policy

### Normative behavior

When the extension builds the policy of a page, it SHALL set its default source to none and open only the named kinds of source of the policy table (scripts and styles from the webview source or with the page nonce, images from the webview source and data URIs, fonts and media from the webview source), set connect, frame, object and worker sources, the base address and form action to none, put no bare wildcard source, unsafe-inline or unsafe-eval in it, and place it as the first meta of the head in place of any policy of the document.

### Scenario S1 (nominal): Rendered page starts from none
- GIVEN a rendered preview page, or a policy built for any webview source and nonce
- WHEN its policy is read
- THEN it starts with default-src 'none' and every other directive narrows or opens a named kind of source

### Scenario S2 (nominal): Directive table
| Directive | Value | Effect |
| --- | --- | --- |
| script-src | 'nonce-' followed by the page nonce, nothing else | A script runs only with the page nonce; its dynamic imports inherit it; a script from the webview source without a nonce is not allowed |
| style-src | the webview source and 'nonce-' followed by the page nonce, nothing else | A style element with the nonce loads; an element with a style attribute is not allowed, because there is no unsafe-inline |
| img-src | the webview source followed by data: | A local image loads; an image whose address is on the network is not allowed. The data: source exists for the inline icons that styles load as masks and images |
| font-src | the webview source only | Bundled fonts for maths load; a font on the network is not allowed |
| media-src | the webview source only | A local video loads |
| connect-src, frame-src, object-src, worker-src | 'none' | A fetch call to a network address is blocked |
| base-uri, form-action | 'none' | A base element does not rebase relative addresses and a form cannot submit |

### Scenario S3 (boundary): No wildcard, unsafe-inline or unsafe-eval
| Input | Outcome |
| --- | --- |
| The webview source vscode-webview://unit and a nonce | The policy holds no bare asterisk source, no unsafe-inline and no unsafe-eval |
| The webview source that VS Code supplies, 'self' https://*.vscode-cdn.net | No source is a bare asterisk; the asterisk of the subdomain wildcard stays inside the host name |

### Scenario S4 (refusal): The policy of the document is replaced
| Input | Outcome |
| --- | --- |
| A page whose head holds a meta policy default-src * | One policy remains, the extension's, as the first child of the head, and the weaker text is gone |
| A page with a Content-Security-Policy meta element in its body | The element in the body is not removed; only the policy of the head is replaced |

### Scenario S5 (nominal): Status page
- GIVEN a preview waiting for its first render, or a preview whose render failed (the pending, error and missing-source pages)
- WHEN the status page is built
- THEN it holds the policy meta with a nonce of its own (a fresh nonce for the error page), a style element that carries the nonce, and no script element

### Scenario S6 (boundary): An attribute value cannot move or remove the policy
| Input | Outcome |
| --- | --- |
| A head start tag whose attributes hold `>` and a script tag | One policy meta, the extension's, is the first element child of the head and starts with `default-src 'none'`; no script element of the page lacks the page nonce, except the application/json runtime context |
| A meta in the head whose attributes hold the text `http-equiv=content-security-policy` and a `>` followed by a script tag | One policy meta, the extension's, is the first element child of the head; no script element of the page lacks the page nonce, except the application/json runtime context |
| A page whose text mentions `http-equiv` | One policy meta, the extension's, is the first element child of the head, and the page parses to the same document as one that does not mention it |

### Known issues
- Known issue: the webview source VS Code supplies is 'self' https://*.vscode-cdn.net, a subdomain wildcard of the webview origin, so the policy text of a real page does contain an asterisk (deduced from the VS Code 1.143.1 extension host, not run).

### Related requirements
- SwRS-MDOKFSTUDIO-TRUST-011: a kept script with a source gets the nonce
- SwRS-MDOKFSTUDIO-DIAG-024: the built-in PlantUML engine needs no network
- SwRS-MDOKFSTUDIO-TRUST-036: the sanitizer leaves a form that would escape it; the policy is the second wall
- SwRS-MDOKFSTUDIO-TRUST-022: the nonce of the page

### Verification notes
- Method: test/security/html-policy.test.ts (generates a restrictive nonce-bearing CSP; adds the CSP as a head meta without retaining a weaker policy) checks default-src 'none', the script, image and no-wildcard rows and the replacement of the policy of the head.
- Method: test/security/cspInjection.test.ts (the policy is spliced into the head and the rest of the page is left as written; a weaker policy meta in the head is dropped, in any case and quoting, while the one in the body stays; a document without a head element still gets the policy) checks the scenario The policy of the document is replaced (head meta replaced, body meta kept); a head-like text in an attribute of the root element falls back to the tree. The splice is a string operation on the head of the page the sanitizer wrote, with the tree only for a document without a head.
- Method: test/session/previewRuntimeFile.test.ts (PERF-11: the static stylesheet is a bundle file; the page keeps only the per-render rule inline) checks the policy read back from the rendered page: the style-src nonce and the absence of unsafe-inline.
- Method: test/integration/trusted-suite.ts (the page carries a Content-Security-Policy without unsafe-inline or a wildcard default) checks the rendered page; only the script-src, img-src, no-wildcard and no-unsafe parts are asserted.
- Method: test/security/trustReq.requirements.test.ts (a built policy starts from none and every other directive names a kind of source; fonts and media load only from the webview source; the page may open no connection, frame, object or worker; the page may not change its base address or submit a form; a status page carries the policy and its own nonce and no script) checks the Rendered page starts from none scenario on a built policy, the font-src, media-src, connect-src, frame-src, object-src, worker-src, base-uri and form-action rows one by one and the Status page scenario for the pending, error and missing-source pages built in src/session/webview.ts. The browser effects of the table (a blocked script, style attribute, remote image, remote font, fetch call, base element) are deduced from the policy, not run in a browser.
- Method: test/security/trustReq.pageBuild.requirements.test.ts (a policy meta element in the body is kept as an inert element; only the policy of the head applies) checks the page built by buildPreviewWebviewHtml: the head holds one policy meta, the meta of the body stays without its http-equiv attribute, so it sets no policy.
- Method: test/security/trustReq.pageBuild.requirements.test.ts (a head or a meta with a > in an attribute cannot move or remove the policy, from a document or from a page; a page whose text mentions http-equiv parses to the same document as one that does not) checks the scenario An attribute value cannot move or remove the policy as a guard rail on the shipped pipeline (renderer, sanitizer, injectors, policy): the renderer drops a raw head or meta from a document and the serializer escapes a > in an attribute value, so the policy stays first and single; the tests replay each vector from a document and from a page and assert one policy meta, first element child of the head, starting with default-src 'none', and no script element without the page nonce except the application/json runtime context.
- Criteria: The first directive of the policy is default-src 'none'. script-src has exactly one source, the page nonce, and style-src has exactly two sources. img-src is the webview source followed by data:. font-src and media-src each hold the webview source and nothing else. connect-src, frame-src, object-src, worker-src, base-uri and form-action are each 'none'. No source of any directive is a bare *, and the keywords unsafe-inline and unsafe-eval do not appear. Exactly one Content-Security-Policy meta element remains in the head and no earlier policy text survives. The status markup contains a Content-Security-Policy meta and no script element. The base-uri and form-action rows are the second wall for the base element, which the sanitizer leaves in place (SwRS-MDOKFSTUDIO-TRUST-036), and for a form that would escape the sanitizer.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-006.md): The preview runs no foreign code and unsafe HTML is made inert
<!-- okf:links:end -->
