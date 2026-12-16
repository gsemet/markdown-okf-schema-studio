/**
 * The label size an author gives a Mermaid diagram in its own configuration, read from the source
 * so the page can measure the labels at that size (SwRS DIAG-001 S4, DIAG-045 S2). The drawing uses the size
 * the author sets (Mermaid merges the directive and the front matter over the page's theme), but
 * Mermaid measures the labels in the page, in an element sized by the pinned default: a label
 * measured at 14px and drawn at 20px would be cut. Pure: no Mermaid, no DOM.
 */

/** A size the measure element can take: a number of pixels or points, `px` assumed when bare. */
const SIZE = /^(\d+(?:\.\d+)?)\s*(px|pt)?$/u;

/** The size as a CSS length, or undefined when it is not one the measure can take. */
function cssSize(value: unknown): string | undefined {
  const match = SIZE.exec(typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "");
  return match ? `${match[1]}${match[2] ?? "px"}` : undefined;
}

/** The `fontSize` of the `themeVariables` of one configuration object, as Mermaid reads it. */
function themeFontSize(config: unknown): string | undefined {
  if (!config || typeof config !== "object") return undefined;
  const variables = (config as { themeVariables?: unknown }).themeVariables;
  if (!variables || typeof variables !== "object") return undefined;
  return cssSize((variables as { fontSize?: unknown }).fontSize);
}

/** The size set by the `%%{init: ...}%%` directives (the last one that sets it wins, as in Mermaid). */
function directiveSize(source: string): string | undefined {
  let size: string | undefined;
  for (const match of source.matchAll(/%%\{\s*(?:init|initialize)\s*:([\s\S]*?)\}%%/gu)) {
    try {
      // Mermaid accepts single quotes in the directive: it reads the text as JSON after turning them into double quotes.
      size = themeFontSize(JSON.parse(match[1]!.replace(/'/gu, "\""))) ?? size;
    } catch {
      // Not JSON: Mermaid reports its own error when it draws; the default size stays.
    }
  }
  return size;
}

/** The size set by the front matter (`config:` / `themeVariables:` / `fontSize:`), line by line. */
function frontMatterSize(source: string): string | undefined {
  const front = /^\s*---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u.exec(source)?.[1];
  if (front === undefined) return undefined;
  let inVariables = false;
  let indent = -1;
  for (const line of front.split(/\r?\n/u)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const depth = line.length - line.trimStart().length;
    if (/^\s*themeVariables\s*:\s*$/u.test(line)) {
      inVariables = true;
      indent = depth;
      continue;
    }
    if (inVariables && depth <= indent) inVariables = false;
    const value = inVariables ? /^\s*fontSize\s*:\s*["']?([^"'#]*?)["']?\s*(?:#.*)?$/u.exec(line)?.[1] : undefined;
    if (value !== undefined) return cssSize(value);
  }
  return undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
/**
 * The label size the diagram sets in its own configuration, as a CSS length (`"20px"`), or
 * undefined when it sets none (or one the measure cannot take). A `%%{init}%%` directive wins over
 * the front matter, as in Mermaid.
 */
export function authorFontSize(source: string): string | undefined {
  return directiveSize(source) ?? frontMatterSize(source);
}
