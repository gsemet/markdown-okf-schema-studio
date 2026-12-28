/**
 * What Mermaid 12.4 did by default with each diagram type that Mermaid 13 lays out as a graph, with
 * one diagram of each type that was laid out by ELK. A record of the past: it changes only when the
 * installed Mermaid has another graph type, which then has to be entered here.
 */

/** `elk` when Mermaid 12.4 laid the type out with ELK; `other` when it did not, or had no such type. */
export const MERMAID_12_LAYOUTS: Readonly<Record<string, "elk" | "other">> = {
  agentflow: "elk",
  architecture: "other",
  class: "elk",
  er: "elk",
  flowchart: "elk",
  json: "other",
  mindmap: "other",
  requirement: "elk",
  state: "elk",
  usecase: "elk",
};

/** Links that cross and loop back, so two layout engines route them differently. */
const LINKS: ReadonlyArray<readonly [string, string]> = [["A", "B"], ["B", "C"], ["B", "D"], ["D", "B"], ["A", "C"], ["C", "E"], ["D", "E"], ["E", "A"]];
const links = (arrow: (from: string, to: string) => string): string[] => LINKS.map(([from, to]) => `  ${arrow(from, to)}`);

/** One diagram for each type that {@link MERMAID_12_LAYOUTS} gives `elk`, under the same name. */
export const ELK_SOURCES: Readonly<Record<string, readonly string[]>> = {
  agentflow: ["agentflow TD", ...links((a, b) => `${a} --> ${b}`)],
  class: ["classDiagram", ...links((a, b) => `${a} --> ${b}`)],
  er: ["erDiagram", ...links((a, b) => `${a} ||--o{ ${b} : has`)],
  flowchart: ["flowchart TD", ...links((a, b) => `${a} --> ${b}`)],
  requirement: ["requirementDiagram",
    ...["A", "B", "C", "D", "E"].flatMap((name) => [`  requirement ${name} {`, `    id: ${name}`, "    text: it runs", "  }"]),
    ...links((a, b) => `${a} - traces -> ${b}`)],
  state: ["stateDiagram-v2", ...links((a, b) => `${a} --> ${b}`)],
  usecase: ["usecase-beta", "  actor User", "  actor Admin", "  User --> Login", "  User --> Search", "  Admin --> Login", "  Admin --> Manage", "  Search --> Login", "  User --> Manage"],
};

/** A swimlane, whose lanes a layout of the flowchart section would replace. */
export const SWIMLANE_SOURCE: readonly string[] = [
  "swimlane-beta LR", "  subgraph one", "    A --> B", "    B --> C", "  end",
  "  subgraph two", "    D --> E", "  end", "  B --> D", "  E --> A", "  C --> E",
];
