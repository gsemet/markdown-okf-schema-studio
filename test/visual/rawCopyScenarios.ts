/**
 * The raw copy of a native selection (CR-480): the clipboard gets the Markdown under the selection.
 */

import { WIDE } from "./scenarioAssertions";
import type { ScenarioDefinition } from "./scenarioAssertions";

export const RAW_COPY_SCENARIOS: ScenarioDefinition[] = [
  {
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-056#S1
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-058#S1
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-060#S1
    id: "block-editing/v55-raw-copy-light-900",
    fixture: "97-raw-copy",
    theme: "light",
    ...WIDE,
    scroll: { kind: "top" as const },
    editMode: false,
    rawCopyChecks: true,
    description: "Light theme, 900 px pane, reading mode: a native selection copies the exact Markdown between the "
      + "characters under its edges (thematic break, table, nested admonitions, the diagram, the properties table), "
      + "Select all copies the whole source, the side-by-side card copies the current side only, a text area, "
      + "a field and a comment popover stay native, and a render without source text gives the shown text (the "
      + "`selected` step shows a selection).",
  },
  {
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S2
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-062#S2
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-063#S2
    id: "block-editing/v56-raw-copy-balanced-light-900",
    fixture: "97-raw-copy",
    theme: "light",
    ...WIDE,
    scroll: { kind: "top" as const },
    editMode: false,
    rawCopyBalanceChecks: true,
    render: { rawCopyBalanceEdges: true },
    description: "Light theme, 900 px pane, reading mode, `preview.rawCopy.balanceEdges` on: a selection starting inside "
      + "bold text copies the bold delimiters again, a selection ending inside an admonition copies its closing line, "
      + "and a selection inside one paragraph stays the exact characters.",
  },
];
