/**
 * The 13 requirement scopes of `requirements/config.yml`, in the order of the areas of the viewer.
 * They are the source of the area titles and descriptions; the e2e groups of `test/shared/e2eGroups.ts`
 * are not the scopes. `delivery` is the project itself: the viewer shows it apart from the area cards.
 * `test/site/requirementsViewer/scopes.test.ts` checks this list against `config.yml` and the table
 * "Scopes" of `requirements/guidelines/project.guidelines.md`.
 */
export interface ScopeInfo {
  readonly id: string;
  readonly title: string;
  /** The "holds" sentence of the guideline table. */
  readonly holds: string;
  /** Shown apart from the product area cards. */
  readonly apart?: boolean;
}

export const SCOPES: readonly ScopeInfo[] = [
  { id: "gfm", title: "GitHub Flavored Markdown", holds: "CommonMark and the GFM 0.29 constructs as the preview renders them, the extras GitHub documents and fenced code blocks; checked against representative examples of the GFM spec, known deviations listed." },
  { id: "markdown-extensions", title: "Markdown extensions", holds: "The Studio's own additions to Markdown: legacy bold alert markers, coloured spans, task markers outside list items and radio choices." },
  { id: "myst", title: "MyST syntax", holds: "MyST directives, roles and the code directive." },
  { id: "diagrams", title: "Diagrams", holds: "Mermaid, PlantUML, Excalidraw, draw.io and chart fences and files." },
  { id: "frontmatter", title: "Frontmatter", holds: "The frontmatter schema, its checks and its editing." },
  { id: "preview", title: "Preview", holds: "How the page shows any content: layout, width, theme, zoom, toolbar, navigation, the Studio's own styling of the content (for example the tints of a table) and display settings." },
  { id: "editing", title: "Editing", holds: "Editing in the page: block editing, the palette and slash menu, ticking a checkbox or a task-list item." },
  { id: "tables", title: "Tables", holds: "Editing a table." },
  { id: "review", title: "Review", holds: "Review annotations and comments." },
  { id: "workspace", title: "Workspace", holds: "Document lifecycle, synchronisation and the files around a document." },
  { id: "trust", title: "Trust and security", holds: "Security and the trust the user places in a document." },
  { id: "embed", title: "Embedded Studio", holds: "The Studio embedded in a web application." },
  { id: "delivery", title: "Delivery", holds: "The project itself: release, site, CI, the writing skill and the requirements bundle.", apart: true },
];
