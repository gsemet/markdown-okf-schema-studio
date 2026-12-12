/**
 * A reader of JSON with comments, the format of the VS Code settings files (`settings.json`,
 * `.code-workspace`): `//` and `/* *\/` comments and trailing commas are allowed. Pure module, no
 * dependency.
 */

/**
 * `text` with its comments and trailing commas removed, string contents untouched. A comment is
 * replaced by blanks of the same length, so a later parse error keeps its position.
 */
export function stripJsonComments(text: string): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    const next = text[index + 1];
    if (char === '"') {
      let end = index + 1;
      while (end < text.length && text[end] !== '"') {
        end += text[end] === "\\" ? 2 : 1;
      }
      out += text.slice(index, end + 1);
      index = end + 1;
    } else if (char === "/" && next === "/") {
      while (index < text.length && text[index] !== "\n") {
        out += " ";
        index += 1;
      }
    } else if (char === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += text.slice(index, stop).replace(/[^\r\n]/gu, " ");
      index = stop;
    } else {
      out += char;
      index += 1;
    }
  }
  return removeTrailingCommas(out);
}

/** `text` (comments already blanked) without a comma that only precedes a closing bracket. */
function removeTrailingCommas(text: string): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '"') {
      let end = index + 1;
      while (end < text.length && text[end] !== '"') {
        end += text[end] === "\\" ? 2 : 1;
      }
      out += text.slice(index, end + 1);
      index = end + 1;
    } else if (char === ",") {
      const rest = /^\s*([}\]])/u.exec(text.slice(index + 1));
      out += rest ? " " : ",";
      index += 1;
    } else {
      out += char;
      index += 1;
    }
  }
  return out;
}

/** The value `text` holds, or undefined when it is not valid JSON with comments. */
export function parseJsonc(text: string): unknown {
  try {
    return JSON.parse(stripJsonComments(text.replace(/^\uFEFF/u, "")));
  } catch {
    return undefined;
  }
}
