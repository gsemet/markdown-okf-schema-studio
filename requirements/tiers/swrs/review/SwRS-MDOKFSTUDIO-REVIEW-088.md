---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-088
uuid: 1c339f56-68ca-4703-ac0e-b5d2cd977ca6
title: A commented element of a diagram is found again
description: When Markdown OKF Studio reads a thread on an element of a
  flowchart, it SHALL look for that element in the diagram of the stored rank by
  its identity, then by its source text, then by the nearest position, and else
  hold it not found.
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
  title: Found by its identity
- id: S2
  title: Found by its source text
- id: S3
  title: Parallel arrows
- id: S4
  title: A renamed end of an arrow
- id: S5
  title: Not found
- id: S6
  title: The cost of listing a flowchart
- id: S7
  title: The elements listed are those Mermaid draws
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/diagramTarget.ts
- src/core/comments/flowchartSource.ts
- src/core/comments/inFileSource.ts
tested_in_files:
- test/core/comments/diagramTarget.test.ts
- test/core/comments/flowchartSourceCost.test.ts
- test/core/render/writingSkill.test.ts
- test/page/diagramPickInChromium.test.ts
- test/page/flowchartElementsInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## A commented element of a diagram is found again

### Normative behavior

When Markdown OKF Studio reads a thread on an element of a flowchart, it SHALL look for that element in the diagram of the stored rank by its identity, then by its source text, then by the nearest position, and else hold it not found.

### Scenario S1 (nominal): Found by its identity

- GIVEN a thread on a box, and its flowchart edited so that the box moved to another line or changed its label
- WHEN the document is read
- THEN the box with the same id is the element of the thread, and the stored target is unchanged

The identity is the id the source writes. An arrow with no id of its own, or whose id is gone, is named by its two ends.

### Scenario S2 (boundary): Found by its source text

| Given | Outcome |
| --- | --- |
| no element of that kind has the stored id (a renamed box) | the element of that kind with the stored text |
| a subgraph without id, its line moved | the subgraph with the stored title |
| several elements with the stored text | the nearest to the stored start, the distance counted in code points |
| two at the same distance | the one after the stored start |

### Scenario S3 (boundary): Parallel arrows

| Arrows between the two stored ends | Outcome |
| --- | --- |
| one | that one, whatever its text |
| several, one with the stored text | that one |
| several with the stored text | the nearest of them |
| several, none with the stored text | not found |

### Scenario S4 (boundary): A renamed end of an arrow

| Given | Outcome |
| --- | --- |
| no arrow joins the stored ends, and the stored link carries a label | the arrow with the stored text |
| no arrow joins the stored ends, and the stored link carries no label (`-->`) | not found |

### Scenario S5 (refusal): Not found

- GIVEN a deleted element, a diagram of that rank that is not a flowchart, an element that stands only in another diagram, or a rank that names no diagram between the markers
- WHEN the document is read
- THEN the thread has no element, stays anchored, and its stored target is unchanged

### Scenario S6 (boundary): The cost of listing a flowchart

- GIVEN a flowchart of hostile shapes, or with many threads
- WHEN it is listed
- THEN the characters read per character of source do not grow with the source, one diagram is listed once however many threads name an element of it, and a flowchart with more than 500 links gives no element

### Scenario S7 (nominal): The elements listed are those Mermaid draws

- GIVEN flowcharts of every written form, and those of the visual fixtures
- WHEN the source is listed
- THEN the boxes, arrows and subgraphs and their names are those the locked Mermaid draws
- AND a source of another diagram, or one that cannot be read, gives no element at all

### Verification notes

- Method: test. `test/core/comments/diagramTarget.test.ts` (S1 to S5), `test/core/comments/flowchartSourceCost.test.ts` (S6) and `test/page/flowchartElementsInChromium.test.ts` (S7).
- Criteria: The element of each row; no read changes the document.
- Detail: Only the elements of a Mermaid flowchart are listed. The text of a box is what follows its id at the last place that gives the drawn label, or its id alone; of an arrow, the link between its ends without its id; of a subgraph, the title after its id, else what follows `subgraph`.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-087: the stored target.
- SwRS-MDOKFSTUDIO-REVIEW-089: the highlight of a found element.
- SwRS-MDOKFSTUDIO-REVIEW-090: what a thread shows when its element is not found.
- SwRS-MDOKFSTUDIO-REVIEW-058: the same search for a passage of a code block.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
<!-- okf:links:end -->
