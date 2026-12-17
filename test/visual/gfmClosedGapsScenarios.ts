/**
 * The GFM gaps closed by CR 635, as screenshots: the edition palette with Heading 6, Inline code and
 * the two list buttons, the slash menu filtered on "alert" with the icon of each admonition, and a page
 * with addresses, tildes and disallowed tags shown as text.
 */

import { MAIN, WIDE } from "./scenarioAssertions";
import type { ScenarioDefinition } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";

const PALETTE = ".sphinx-preview-edit-palette";
const OPEN_PARAGRAPH = { click: `${MAIN} p:first-of-type`, waitMs: 400 };
const OPEN_HEADING_LIST = { click: `${PALETTE} [data-edit-action='heading']`, waitMs: 300 };

const PALETTE_ASSERTIONS: ContentAssertion[] = [
  { message: "the palette shows Inline code right after Strikethrough", selector: `${PALETTE} [data-edit-action='inlineCode']`, count: 1, visible: true, expr: "document.querySelector(\".sphinx-preview-edit-palette [data-edit-action='strikethrough']\").nextElementSibling === document.querySelector(\".sphinx-preview-edit-palette [data-edit-action='inlineCode']\")" },
  { message: "the palette shows the Bulleted list and Numbered list buttons between Code block and Blockquote", selector: `${PALETTE} [data-edit-action='bulletList']`, count: 1, visible: true, expr: "[...document.querySelectorAll('.sphinx-preview-edit-palette > button')].map((button) => button.dataset.editAction).join(',').includes('codeFence,bulletList,numberedList,quote')" },
  { message: "the Heading list offers Heading 6", selector: ".sphinx-preview-edit-palette-menu", min: 1, expr: "document.querySelector('.sphinx-preview-edit-palette-menu').textContent.includes('Heading 6')" },
];

export const GFM_CLOSED_GAPS_SCENARIOS: ScenarioDefinition[] = [
  {
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-081#S2
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-130#S3
    id: "palette-slash/v44-palette-heading6-inline-code-lists-light-900",
    fixture: "05-long-chapter",
    theme: "light",
    ...WIDE,
    scroll: { kind: "top" as const },
    editMode: true,
    pageActions: [OPEN_PARAGRAPH, OPEN_HEADING_LIST],
    contentAssertions: PALETTE_ASSERTIONS,
    description: "Edit mode, light theme, 900 px: the palette of an open paragraph editor has the Inline code button after Strikethrough and the Bulleted list and Numbered list buttons after Code block, and the open Heading list ends with Heading 6.",
  },
  {
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S7
    id: "palette-slash/v45-slash-gfm-alert-icons-light-900",
    fixture: "05-long-chapter",
    theme: "light",
    ...WIDE,
    scroll: { kind: "top" as const },
    editMode: true,
    slashMenuShot: { mode: "gfm" as const, finalQuery: "alert" },
    machineChecks: ["overlay-clipped" as const],
    description: "Slash command menu, palette mode gfm, light theme: /alert lists the Note, Tip, Important, Warning and Caution alerts, each with the icon of its admonition.",
  },
  {
    // @tests_req SwRS-MDOKFSTUDIO-GFM-013#S8
    // @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
    // @tests_req SwRS-MDOKFSTUDIO-GFM-017#S1
    id: "gfm/v16-closed-gaps-light-900",
    fixture: "108-gfm-closed-gaps",
    theme: "light",
    ...WIDE,
    scroll: { kind: "top" as const },
    contentAssertions: [
      { message: "the e-mail, mailto, xmpp and www addresses are four links, and the package version is not one", selector: `${MAIN} p a`, count: 4, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content p a')].map((link) => link.dataset.sphinxPreviewNavigation).join(' ') === 'mailto:ada@example.com mailto:ada@example.com xmpp:ada@example.com http://www.example.com'" },
      { message: "one and two tildes strike, three do not", selector: `${MAIN} del`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content del')].map((del) => del.textContent).join(',') === 'x,y'" },
      { message: "the script and style tags of a sentence are shown as text, and no script or style element is on the page", selector: MAIN, expr: "document.querySelector('#sphinx-myst-preview-content').textContent.includes('<script>alert(1)</script>') && document.querySelector('#sphinx-myst-preview-content').textContent.includes('<style>p { color: red }</style>') && !document.querySelector('#sphinx-myst-preview-content script, #sphinx-myst-preview-content style')" },
    ],
    description: "Light theme, 900 px: addresses are links, one or two tildes strike, and the script and style tags that a document writes are shown as text, in a sentence.",
  },
];
