---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-088
uuid: 1c339f56-68ca-4703-ac0e-b5d2cd977ca6
title: A commented element of a diagram is found again
description: When Markdown OKF Studio reads a thread on an element of a
  diagram, it SHALL look for that element in the diagram of the stored rank by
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
  title: The cost of listing a diagram
- id: S7
  title: The elements listed are those Mermaid draws
- id: S8
  title: A diagram kept in a file
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/classSource.ts
- src/core/comments/diagramFileElements.ts
- src/core/comments/diagramTarget.ts
- src/core/comments/erSource.ts
- src/core/comments/flowchartSource.ts
- src/core/comments/inFileSource.ts
- src/core/comments/readDiagram.ts
- src/core/comments/sequenceSource.ts
- src/core/comments/shownCode.ts
- src/core/comments/stateSource.ts
tested_in_files:
- test/core/comments/diagramTarget.test.ts
- test/core/comments/elementSources.test.ts
- test/core/comments/elementSourcesCost.test.ts
- test/core/comments/flowchartSourceCost.test.ts
- test/core/render/writingSkill.test.ts
- test/integration/realInput/diagramPick.ts
- test/page/diagramPickInChromium.test.ts
- test/page/diagramTypesInChromium.test.ts
- test/page/flowchartElementsInChromium.test.ts
- test/session/commentWorkerHosts.test.ts
- test/session/diagramFileComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A commented element of a diagram is found again

### Normative behavior

When Markdown OKF Studio reads a thread on an element of a diagram, it SHALL look for that element in the diagram of the stored rank by its identity, then by its source text, then by the nearest position, and else hold it not found.

### Scenario S1 (nominal): Found by its identity

- GIVEN a thread on a box, and its diagram edited so that the box moved to another line or changed its label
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

A reworded message of a sequence diagram, among several between the same two ends, is the last row: the nearest message is never taken instead.

### Scenario S4 (boundary): A renamed end of an arrow

| Given | Outcome |
| --- | --- |
| no arrow joins the stored ends, and the stored link carries a label | the arrow with the stored text |
| no arrow joins the stored ends, and the stored link carries no label (`-->`) | not found |

Whether a link carries a label is said by the type of the diagram: in a sequence, class, state or ER diagram, the stored text of a labelled arrow starts with a colon.

### Scenario S5 (refusal): Not found

- GIVEN a deleted element, a diagram of that rank of a type whose elements are not listed, an element that stands only in another diagram, or a rank that names no diagram between the markers
- WHEN the document is read
- THEN the thread has no element, stays anchored, and its stored target is unchanged

### Scenario S6 (boundary): The cost of listing a diagram

- GIVEN a diagram of a listed type, of hostile shapes, or with many threads
- WHEN it is listed
- THEN the characters read per character of source do not grow with the source, one diagram is listed once however many threads name an element of it, and a diagram with more than 500 arrows gives no element

### Scenario S7 (nominal): The elements listed are those Mermaid draws

- GIVEN diagrams of each listed type in every written form, and those of the visual fixtures
- WHEN the source is listed
- THEN the boxes, arrows and groups and their names are those the locked Mermaid draws, apart from what is never an element
- AND a source of another diagram type, or one that cannot be read, gives no element at all

| Type (first statement) | `box` | `arrow` | `subgraph` (any group) |
| --- | --- | --- | --- |
| `flowchart`, `graph`, `flowchart-elk` | a node | a link | a subgraph |
| `sequenceDiagram` | a participant or an actor, declared or only named by a message | a message, to oneself or inside a block included | a `box` frame with a title or a colour; it has no id |
| `classDiagram`, `classDiagram-v2` | a class | a relation, the link of an interface circle included | a `namespace`; the outer one Mermaid draws for `namespace A.B` is not one |
| `stateDiagram`, `stateDiagram-v2` | a simple state | a transition, those of `[*]` and of choice, fork and join points included | a composite state, which is not also a box |
| `erDiagram` | an entity | a relationship | a `subgraph` |

Never an element: notes and the links that tie them; the `alt`, `loop`, `opt` and other blocks of a sequence, activation bars, lifelines and titles; in a state diagram the `[*]`, `<<choice>>`, `<<fork>>` and `<<join>>` points and the regions of a concurrent state; a `box` without colour or title; the interface circle of a class diagram. A name written only as an interface circle gives no box.

### Scenario S8 (boundary): A diagram kept in a file

- GIVEN a thread on an element of a diagram of the stored rank that a `.mmd` file holds (a `{mermaid}` directive with a path, an image link alone in its paragraph, the picture of a figure or an image)
- WHEN the document is read, or the file changes
- THEN the element is looked for as above in the text of the file, read under the include rules (SwRS-MDOKFSTUDIO-DIAG-035)
- AND a file that is missing, outside the folders or too large leaves the element not found, the thread anchored, with no log and no warning, and a file that is back gives the element again

### Verification notes

- Method: test. `test/core/comments/diagramTarget.test.ts` and `test/core/comments/elementSources.test.ts` (S1 to S5), `test/core/comments/flowchartSourceCost.test.ts` and `test/core/comments/elementSourcesCost.test.ts` (S6), `test/core/comments/elementSources.test.ts`, `test/page/flowchartElementsInChromium.test.ts` and `test/page/diagramTypesInChromium.test.ts` (S7), `test/session/diagramFileComments.test.ts` (S8).
- Criteria: The element of each row; no read changes the document.
- Detail: Elements are listed for the Mermaid types of S7 alone. In a flowchart, the text of a box is what follows its id at the last place that gives the drawn label, or its id alone; of an arrow, the link between its ends without its id; of a subgraph, the title after its id, else what follows `subgraph`. In the other types, the text of a box is what gives its drawn label, without its id (`as Alice`, `: Waiting`), else its id at its first mention; of an arrow, its label with the colon, else the link between its ends, cardinalities included; of a group, its title when written apart from its id, else what follows its keyword.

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
