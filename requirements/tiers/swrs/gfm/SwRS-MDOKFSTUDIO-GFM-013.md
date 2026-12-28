---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-013
uuid: 08ce96d2-5a64-426d-a802-35be3f1faecb
title: Bare web and mail addresses become safe links
description: When prose holds a bare http, https or www URL, an e-mail address,
  a mailto address or an xmpp address, Markdown OKF Studio SHALL render it as a
  link that follows the Markdown link policy, leaving trailing sentence
  punctuation outside the link and any text with another meaning or scheme
  unlinked.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-003
depends_on: []
scenarios:
- id: S1
  title: Bare URLs in prose, lists and tables
- id: S2
  title: Trailing punctuation stays outside the link
- id: S3
  title: Text with a meaning is not autolinked
- id: S4
  title: Only web, mail and xmpp addresses are autolinked
- id: S5
  title: Autolinks follow the Markdown link policy
- id: S6
  title: The block editor shows the raw URL
- id: S7
  title: Pathological URLs render in linear time
- id: S8
  title: E-mail, mailto and xmpp addresses become links
- id: S9
  title: Comments never land inside an address
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/bareAddresses.ts
- src/core/render/mystInlineTransforms.ts
tested_in_files:
- test/core/comments/inFileAddresses.test.ts
- test/core/render/bareAddresses.test.ts
- test/core/render/bareUrlAutolink.test.ts
- test/core/render/gfmSpecExamples.test.ts
- test/visual/gfmClosedGapsScenarios.ts
- test/visual/scenarioAssertions.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Bare web and mail addresses become safe links

### Normative behavior

When prose holds a bare http, https or www URL, an e-mail address, a mailto address or an xmpp address, Markdown OKF Studio SHALL render it as a link that follows the Markdown link policy, leaving trailing sentence punctuation outside the link and any text with another meaning or scheme unlinked.

### Scenario S1 (nominal): Bare URLs in prose, lists and tables

- GIVEN a paragraph, a list item and a table cell each containing https://example.com and www.example.com
- WHEN the preview is rendered
- THEN each URL is a link and the www. link targets http://www.example.com

### Scenario S2 (boundary): Trailing punctuation stays outside the link

| Input | Outcome |
| --- | --- |
| `see https://example.com/a.` | the link ends before the final period |
| `(https://example.com/a_(b))` | the link keeps the balanced parentheses of a_(b) and ends before the last closing parenthesis |
| `(see https://example.com/a)` | the closing parenthesis is outside the link |

### Scenario S3 (refusal): Text with a meaning is not autolinked

| Input | Outcome |
| --- | --- |
| inline code, a fenced block and a Markdown link each containing https://example.com | no additional link is created and the code text is unchanged |
| https://example.com in math, raw HTML, an image or a reference | no link is created |
| a directive option line containing https://example.com | the option text stays literal and no link is created |
| `abchttps://example.com` (glued to a word character) | not a link |
| `abc@example.com` glued to a word character on its left, such as `é@example.com` | not a link |

### Scenario S4 (refusal): Only web, mail and xmpp addresses are autolinked

| Input | Outcome |
| --- | --- |
| `javascript:alert(1)` | stays plain text |
| `ftp://example.com` | stays plain text |
| `data:` and `vbscript:` text | no link is created |
| `www.` and `www.localhost` (no dotted host) | no link is created |
| `lodash@4.17.21` (the last character is not a letter), `a@b.c-` and `a@b_` | no link is created |
| `react@19.0.0-rc`, `pkg@1.x`, `ana@163.com` and `x@1password.com` (the part after the `@` starts with a digit; stricter than GitHub, which links the first two) | no link is created |
| `mailto:pkg@1.x` and `xmpp:pkg@1.x` written bare (same rule) | no link is created |
| `pkg@v2.x` and `mailto:pkg@v2.x` (a letter first and a letter last) | a link, as `ana@example.com` |
| `[x](mailto:pkg@1.x)` and `<mailto:pkg@1.x>` | the link the writer wrote stays |

### Scenario S5 (nominal): Autolinks follow the Markdown link policy

- GIVEN a bare https://example.com URL, and a bare URL whose generated link the sanitizer would reject
- WHEN the rendered HTML is sanitized
- THEN the first link carries the same attributes and navigation routing as [x](https://example.com), and the rejected link is removed exactly as for a Markdown link

### Scenario S6 (nominal): The block editor shows the raw URL

- GIVEN a paragraph 'visit https://example.com now', and a paragraph with www.example.com
- WHEN the block editor source is requested
- THEN the text equals the original source, so the www.example.com paragraph still reads www.example.com and not an https:// link

### Scenario S7 (boundary): Pathological URLs render in linear time

| Input | Outcome |
| --- | --- |
| a 100 000-character URL | rendering takes under 1 s of processor time |
| 100 000 characters of a, of @ or of a@ | the address scan alone (`bareAddresses.ts`, not the whole render) takes under 1 s of processor time |
| a URL followed by 50 000 closing parentheses | rendering takes under 1 s of processor time and the link ends at the balanced position |

### Scenario S8 (nominal): E-mail, mailto and xmpp addresses become links

| Written | Link target | Shown text |
| --- | --- | --- |
| `ana@example.com` | `mailto:ana@example.com` | as written |
| `mailto:ana@example.com` | as written | as written |
| `xmpp:ana@example.com` and `xmpp:ana@example.com/room` | as written, with the one optional `/` part | as written |
| `see ana@example.com.` | `mailto:ana@example.com`, the final dot outside the link | `ana@example.com` |
| `https://user@example.com/a` | one link, as written | as written, no second link inside it |

### Scenario S9 (boundary): Comments never land inside an address

- GIVEN a comment on the words beside or around an e-mail, a mailto or an xmpp address
- WHEN the comment marker is placed in the file
- THEN the marker is outside the address and the link stays whole
- AND a version number after the `@` (`react@19.0.0-rc`, `pkg@1.x`) is plain text, so a marker is placed around it as around any text and never inside it

### Verification notes

- Method: test/core/render/bareUrlAutolink.test.ts (all scenarios: unit tests on the render pipeline output, the sanitized output and the block editor source; the pathological inputs with a timing bound of 1 s).
- Method: test/core/render/gfmSpecExamples.test.ts (examples of the GFM spec 0.29-gfm autolinks section rendered and compared by structure: scenarios S1 to S4; the known deviations are listed in test/core/render/gfm-spec-examples/deviations.json).
- Method: test/core/render/bareAddresses.test.ts (scenarios S8: each row, the refusals and the 1 s limit of the address scan alone, not the whole render, on 100 000 characters of a, @, a@ and a@1; the S4 rows of the version numbers, on the render and on the scanner) and test/core/comments/inFileAddresses.test.ts (scenario S9, with the version numbers).
- Method: test/core/render/bareUrlAutolink.test.ts, the unit test on the version numbers after the @ (scenario S4).
- Criteria: Link elements exist for every bare URL in prose contexts and none in directive options, code, links, math, raw HTML, images, references, e-mail addresses or unsafe schemes; the link text equals the URL without trailing punctuation; autolink and Markdown link outputs are identical after sanitizing; the editor source text is byte-identical to the document source; the 100 000-character URL renders in under 1 s of processor time, and the address scan alone reads 100 000 characters of a, @, a@ and a@1 in under 1 s of processor time.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
<!-- okf:links:end -->
