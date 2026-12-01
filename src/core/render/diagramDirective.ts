import type { MystNode } from "./mystNode";

/** What a diagram directive holds. The MyST parser knows none of them, so its text is unsplit. */
export interface DiagramDirectiveParts {
  /** The argument, a file path; empty when none. */
  readonly path: string;
  /** The option lines at the top of the body, `:name: value`; the last of a name wins. */
  readonly options: ReadonlyMap<string, string>;
  /** The rest of the body, the inline source; empty when none. */
  readonly source: string;
}

const OPTION_LINE = /^[ \t]*:([\w-]+):(.*)$/u;

/**
 * Splits an unknown directive as the parser leaves it: `args`, then a `value` that starts with the
 * option lines (the parser folds every option form back into it). The file read and the figure pass
 * both use it, so they agree.
 */
export function splitDiagramDirective(node: MystNode): DiagramDirectiveParts {
  const lines = (node.value ?? "").split(/\r\n|\r|\n/u);
  const options = new Map<string, string>();
  let index = 0;
  while (index < lines.length) {
    const option = OPTION_LINE.exec(lines[index]);
    if (!option) break;
    options.set(option[1], option[2].trim());
    index += 1;
  }
  while (index < lines.length && !lines[index].trim()) index += 1;
  return { path: node.args?.trim() ?? "", options, source: lines.slice(index).join("\n").trimEnd() };
}
