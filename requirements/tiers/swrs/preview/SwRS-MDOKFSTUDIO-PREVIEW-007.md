---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-007
uuid: 725d038d-c6c0-4ea4-8cc5-c9b1ea831414
title: Build-dependent constructs show an inert placeholder with a warning
description: When a document holds a construct that only a full project build
  can resolve, Markdown OKF Studio SHALL render an inert, muted placeholder that
  shows its name, arguments and body as text, and list a warning for a
  directive, a notebook output or a code cell output while the render stays
  successful.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-003
- StRS-MDOKFSTUDIO-MYST-002
depends_on: []
scenarios:
- id: S1
  title: Unknown directive
- id: S2
  title: Directives that only a build resolves
- id: S3
  title: Citations
- id: S4
  title: Bibliography directive
- id: S5
  title: Notebook output and code cell output
- id: S6
  title: Inert styling
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/core/render/mystNormalize.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/core/render/mystFeatures.test.ts
- test/core/render/mystPaletteRendering.test.ts
- test/core/render/renderReq.renderingCore.requirements.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Build-dependent constructs show an inert placeholder with a warning

### Normative behavior

When a document holds a construct that only a full project build can resolve, Markdown OKF Studio
SHALL render an inert, muted placeholder that shows its name, arguments and body as text, and list a
warning for a directive, a notebook output or a code cell output while the render stays successful.

### Scenario S1 (nominal): Unknown directive
- GIVEN an unknown directive `{foo} bar` with a body, or `{animation}` with a body, on line 4
- WHEN the preview renders
- THEN a placeholder shows `{foo} bar` and the body text, mapped to its line
- AND the status region lists one warning "Directive {foo} is not available outside a full build." with line 4 and the status is "Preview ready"

### Scenario S2 (boundary): Directives that only a build resolves
| Input | Outcome |
| --- | --- |
| `toc` | the same placeholder and the same warning |
| `{embed}` | the same placeholder and the same warning |
| `{glossary}` | the same placeholder and the same warning |
| an unexpanded `{include}` | the same placeholder and the same warning |
| a known directive that renders to nothing | the placeholder is shown, not an empty gap, with the warning |
| a supported directive (admonitions, figure, image, tables, grid, toctree, math, code family, mermaid, uml, include) | no placeholder and no such warning |
| a document with no unresolved directive | no such warning is listed |

### Scenario S3 (boundary): Citations
| Input | Outcome |
| --- | --- |
| `{cite}`smith2020`` | `[smith2020]` in muted text with the tooltip "Unresolved citation: smith2020"; an inert citation placeholder; no warning is listed |
| `{cite}`a,b,c`` in a paragraph, a list and an admonition | the group stays in its paragraph with every key kept and no warning is listed |
| a document without a `{bibliography}` | no bibliography is appended |

### Scenario S4 (nominal): Bibliography directive
- GIVEN a `{bibliography}` directive
- WHEN the preview renders
- THEN a placeholder shows `{bibliography}`, mapped to its line
- AND the status region lists the warning "Directive {bibliography} is not available outside a full build." with that line
- AND a document without the directive shows no such placeholder and no such warning

### Scenario S5 (nominal): Notebook output and code cell output
- GIVEN an unexecuted `{code-cell}` output
- WHEN the preview renders
- THEN a note "Code cell output is not executed in the active-file preview; it is available in a full project build." is shown with a warning on its line
- AND a `#tbl:` notebook output reference shows a note "Notebook output #tbl:... is only available in a full project build." with a warning on its line

### Scenario S6 (nominal): Inert styling
| Placeholder | Style |
| --- | --- |
| unresolved directive | muted text in a dashed box |
| citation | muted text with a dotted underline and a help cursor |
| notebook output | muted text |
| bibliography | muted text |

### Verification notes
- Method: test/core/render/mystFeatures.test.ts, tests "project-scoped roles and directives degrade to labelled placeholders" (unknown directive, directives that only a build resolves, citations) and "Jupyter table output embeds show a project-build placeholder" (the `#tbl:` case); "MyST code-cell directives render numbered input without claiming execution" (code cell output)
- Method: test/integration/projectFeatures.test.ts, suite run() (unknown directive warning with its line and "Preview ready"; no warning without an unresolved directive)
- Method: test/core/render/gridToctree.test.ts, test "a toctree lists links labelled by the target H1, the file name or an explicit title" (supported directives show no placeholder)
- Method: test/core/render/mystPaletteRendering.test.ts, test "T30: a {cite} inserted by the edition palette renders the citation placeholder" (citations)
- Method: test/core/render/renderReq.renderingCore.requirements.test.ts, test "a {bibliography} directive shows the generic placeholder with its warning, a document without it none" (bibliography directive: placeholder, its line, the exact warning)
- Method: test/core/preview/previewStyles.test.ts, test "MyST table alignment and notebook output placeholders are styled" (inert styling)
- Criteria: One warning per placeholder with its line and a ready status; a citation yields a placeholder and no added section or warning; the placeholder classes carry the muted, dashed and dotted styles.
- Constructs: an unknown directive, toc, an unexpanded include, embed, glossary, a known directive that renders nothing, a cite role, a bibliography directive, a #tbl: notebook output reference and an unexecuted code-cell output.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-003](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-003.md): A reader sees what cannot be rendered and keeps a usable preview
  - [StRS-MDOKFSTUDIO-MYST-002](../../strs/myst/StRS-MDOKFSTUDIO-MYST-002.md): A writer sees constructs a build resolves as labelled placeholders
<!-- okf:links:end -->
