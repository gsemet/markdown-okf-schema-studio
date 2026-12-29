/**
 * The reading of dollar amounts as it was before CR 729, kept as the reference of the text it returns:
 * it read a long line again at each backtick and each `<`.
 */

const DOLLAR_PLACEHOLDER = "\uE002";
const DOLLAR_WHITESPACE = /\s/u;

function isEscapedDollar(source: string, index: number): boolean {
  let backslashes = 0;
  for (let cursor = index - 1; cursor >= 0 && source[cursor] === "\\"; cursor -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function isDollarDigit(value: string | undefined): boolean {
  return value !== undefined && value.trim() !== "" && !Number.isNaN(Number(value));
}

function nextDollar(source: string, start: number): number {
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === "$" && !isEscapedDollar(source, index)) return index;
  }
  return -1;
}

function nextDoubleDollar(source: string, start: number): number {
  for (let index = start; index < source.length - 1; index += 1) {
    if (source[index] === "$" && source[index + 1] === "$" && !isEscapedDollar(source, index)) {
      return index;
    }
  }
  return -1;
}

function closingFence(source: string, index: number): number | undefined {
  const lineStart = source.lastIndexOf("\n", index - 1) + 1;
  if (!/^ {0,3}$/u.test(source.slice(lineStart, index))) return undefined;
  const marker = source[index];
  if (marker !== "`" && marker !== "~") return undefined;
  let markerEnd = index;
  while (source[markerEnd] === marker) markerEnd += 1;
  const markerLength = markerEnd - index;
  if (markerLength < 3) return undefined;
  const openingLineEnd = source.indexOf("\n", markerEnd);
  if (openingLineEnd < 0) return source.length;
  for (let lineStart = openingLineEnd + 1; lineStart < source.length; ) {
    const lineEnd = source.indexOf("\n", lineStart);
    const end = lineEnd < 0 ? source.length : lineEnd;
    const line = source.slice(lineStart, end).replace(/\r$/u, "");
    const match = /^( {0,3})([`~]+)/u.exec(line);
    if (match && match[2][0] === marker && match[2].length >= markerLength
      && /^[ \t]*$/u.test(line.slice(match[0].length))) {
      return lineEnd < 0 ? end : lineEnd + 1;
    }
    if (lineEnd < 0) break;
    lineStart = lineEnd + 1;
  }
  return source.length;
}

function protectedRegionEnd(source: string, index: number): number | undefined {
  if (source[index] === "`" && !isEscapedDollar(source, index)) {
    const fenceEnd = closingFence(source, index);
    if (fenceEnd !== undefined) return fenceEnd;
    let markerEnd = index;
    while (source[markerEnd] === "`") markerEnd += 1;
    const marker = source.slice(index, markerEnd);
    const end = source.indexOf(marker, markerEnd);
    if (end >= 0) return end + marker.length;
  }
  if (source.startsWith("<!--", index)) {
    const end = source.indexOf("-->", index + 4);
    return end < 0 ? source.length : end + 3;
  }
  if (source[index] === "<" && /[A-Za-z/!?]/u.test(source[index + 1] ?? "")) {
    const end = source.indexOf(">", index + 1);
    if (end >= 0) return end + 1;
  }
  return undefined;
}

/** Masks only dollar delimiters that the MyST dollarmath rules reject. */
export function formerPrepareDollarAmounts(source: string): string {
  if (!source.includes("$")) return source;
  let prepared = "";
  let copied = 0;
  for (let index = 0; index < source.length; ) {
    const ch = source.charCodeAt(index);
    // Fast skip over ordinary characters: only `` ` ``, `<`, and `$` can open a protected region or math.
    if (ch !== 36 && ch !== 96 && ch !== 60) {
      index += 1;
      continue;
    }
    const protectedEnd = protectedRegionEnd(source, index);
    if (protectedEnd !== undefined) {
      index = protectedEnd;
      continue;
    }
    if (ch !== 36 || isEscapedDollar(source, index)) {
      index += 1;
      continue;
    }
    const doubleEnd = source.charCodeAt(index + 1) === 36 ? nextDoubleDollar(source, index + 2) : -1;
    if (doubleEnd >= 0) {
      index = doubleEnd + 2;
      continue;
    }
    const end = nextDollar(source, index + 1);
    const openingAllowed = !DOLLAR_WHITESPACE.test(source[index + 1] ?? "")
      && !isDollarDigit(source[index - 1]);
    const closingAllowed = end > index + 1
      && !DOLLAR_WHITESPACE.test(source[end - 1] ?? "")
      && !isDollarDigit(source[end + 1]);
    if (openingAllowed && closingAllowed) {
      index = end + 1;
    } else {
      prepared += source.slice(copied, index) + DOLLAR_PLACEHOLDER;
      index += 1;
      copied = index;
    }
  }
  if (copied === 0) return source;
  return copied < source.length ? prepared + source.slice(copied) : prepared;
}
