---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-087
uuid: 076d4ca7-2e57-4939-9ace-2017e379dcf5
title: A thread can name an element of a diagram
description: When a thread block holds a target of kind diagram, Markdown OKF
  Studio SHALL read it as the rank of the diagram between the markers of the
  thread and the box, arrow or subgraph named with its source text and position,
  and keep it byte for byte when it writes the block.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
- StRS-MDOKFSTUDIO-REVIEW-005
scenarios:
- id: S1
  title: A written target reads back
- id: S2
  title: A target that cannot be read
- id: S3
  title: The target element is kept
- id: S4
  title: The rank of the diagram
- id: S5
  title: The source the positions count
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- skills/review/scripts/comment.py
- src/core/comments/diagramTarget.ts
- src/core/comments/inFileBlockRead.ts
- src/core/comments/inFileFormat.ts
- src/core/comments/inFileSource.ts
- src/core/render/diagramFigures.ts
tested_in_files:
- test/core/comments/diagramTarget.test.ts
- test/core/comments/plantUmlSources.test.ts
- test/page/diagramPickInChromium.test.ts
- test/page/plantUmlFileInChromium.test.ts
- test/page/plantUmlPickInChromium.test.ts
- test/session/diagramFileComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A thread can name an element of a diagram

### Normative behavior

When a thread block holds a target of kind diagram, Markdown OKF Studio SHALL read it as the rank of the diagram between the markers of the thread and the box, arrow or subgraph named with its source text and position, and keep it byte for byte when it writes the block.

### Scenario S1 (nominal): A written target reads back

- GIVEN a thread block whose `<target kind="diagram">` element, before its first comment, holds `diagram`, `element` (`box`, `arrow` or `subgraph`), the names of the element (`id` for a box, `from` and `to` for an arrow, `id` for a subgraph or an arrow only when the source writes one), `start` and `end` as `line:column`, and the source text of the element as its body
- WHEN the block is written, with LF or CRLF line endings, and the document is read again
- THEN the thread holds the same rank, element, names, positions and text, a text that holds `-->`, `</target>` or `&` included
- AND the thread takes no code passage

### Scenario S2 (refusal): A target that cannot be read

| Input | Outcome |
| --- | --- |
| an unknown or repeated attribute | the thread block is not valid |
| no `diagram`, or a rank below 1 | the thread block is not valid |
| no `element`, or another value than `box`, `arrow` or `subgraph` | the thread block is not valid |
| a box without `id`, an empty `id`, a box or a subgraph with `from` or `to` | the thread block is not valid |
| an arrow without `from` or without `to`, or with an empty one | the thread block is not valid |
| no `start` or no `end`, a line or a column below 1, an end before the start | the thread block is not valid |
| an empty text, or one of more than 10 000 characters | the thread block is not valid |

### Scenario S3 (nominal): The target element is kept

- GIVEN a thread with a diagram target
- WHEN it is replied to, resolved or reopened, or a save repairs its start marker
- THEN the target element stays byte for byte
- AND a delete removes it with its thread block

### Scenario S4 (boundary): The rank of the diagram

| Between the markers | Counted |
| --- | --- |
| a diagram of any registered kind written as a fence, or as a directive with a source (`{mermaid}`, with options or not, `{code-block} mermaid`) | yes, in the order the page shows them |
| a diagram file of any registered kind (a directive with a path, an image link alone in its paragraph, the picture of a figure or an image), also one that cannot be read; markers around one such block wrap one diagram | yes |
| a code block, an empty diagram directive, a diagram of included content | no |

A rank that names no diagram between the markers leaves the element not found (SwRS-MDOKFSTUDIO-REVIEW-090).

### Scenario S5 (boundary): The source the positions count

| Block, with two blank lines before its first statement (`flowchart LR`, `@startuml`) | Line 1 of `start` and `end` |
| --- | --- |
| a `mermaid` or `plantuml` fence | the first blank line |
| a `{mermaid}`, `{plantuml}` or `{uml}` directive, fenced or with colons, with option lines or not, and `{code-block} mermaid` | the first statement |
| a `.mmd` or `.puml` file that a directive with a path, an image link or a figure shows | the first blank line, the first line of the file |

In each case line 1 is the first line of the "Diagram source" panel.

### Verification notes

- Method: test. `test/core/comments/diagramTarget.test.ts` (S1 to S5) and `test/session/diagramFileComments.test.ts` (S4 and S5 with a diagram file).
- Criteria: Reading what was written gives the same target, each broken input makes the block not valid, and the target element is unchanged after each change that keeps the thread.
- Detail: The lines and columns count the source of the diagram as its "Diagram source" panel shows it: 1-based lines and code point columns, the first and the last character both included. The byte order mark at the start of a `.puml` file is no column.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-088: how the element is found in the diagram.
- SwRS-MDOKFSTUDIO-REVIEW-057 and SwRS-MDOKFSTUDIO-REVIEW-065: the other target kinds of a thread block.
- SwRS-MDOKFSTUDIO-REVIEW-080: the comment CLI lists the target.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
<!-- okf:links:end -->
