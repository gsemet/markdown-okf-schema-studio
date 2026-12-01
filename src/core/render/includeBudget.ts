/**
 * The include budget of one render: the ceilings on include expansion, and the counters every file
 * the render reads (`{include}`, chart data, diagram files) is charged to.
 */

import type { MystNode } from "./mystNode";
import type { MystIncludeSource, RenderDiagnostic } from "./mystTypes";

/** Per-render ceilings on include expansion; beyond them includes stay placeholders. */
export const INCLUDE_BUDGET_MAX_EXPANSIONS = 2000;
/** Counts UTF-16 code units of included source text (`string.length`), not encoded bytes. */
export const INCLUDE_BUDGET_MAX_CHARS = 10 * 1024 * 1024;

/** Shared by every `expandIncludes` call of one render. */
export interface IncludeBudget {
  expansions: number;
  bytes: number;
  exhausted: boolean;
  /** `resolveInclude` results by directory and request; `null` records an unresolved include. */
  resolved: Map<string, MystIncludeSource | null>;
  /** Parsed, not yet expanded ASTs by canonical path; cloned on every use. */
  parsed: Map<string, MystNode>;
}

export function createIncludeBudget(): IncludeBudget {
  return { expansions: 0, bytes: 0, exhausted: false, resolved: new Map(), parsed: new Map() };
}

export function includeBudgetDiagnostic(line: number | undefined): RenderDiagnostic {
  return {
    message: "Include budget exhausted: "
      + `at most ${INCLUDE_BUDGET_MAX_EXPANSIONS} includes or `
      + `${Math.round(INCLUDE_BUDGET_MAX_CHARS / (1024 * 1024))} Mi characters of included text are `
      + "expanded per render; the remaining includes are shown as placeholders.",
    severity: "warning",
    ...(line === undefined ? {} : { line }),
  };
}
