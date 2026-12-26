/**
 * What the last guard of the HTML export knows about addresses: whether an attribute of the file
 * holds one that a browser could request. A reference stays when it is `#id` or a `data:` URI. CSS
 * values and `srcset` are read as a browser reads them, in one pass, so that a hostile value costs
 * a time proportional to its length. Pure module: no host API, no DOM, no Node built-ins.
 */

/** Attributes read as CSS, on any element: `style` and the SVG presentation attributes that take `url()`. */
const CSS_ATTRIBUTES = new Set([
  "style", "fill", "stroke", "clip-path", "mask", "filter", "marker-start", "marker-mid", "marker-end", "cursor",
]);
/** The SVG elements whose `href` is loaded, not followed by a click. */
const REFERRING_ELEMENTS = new Set(["image", "use", "feimage"]);
/** Attributes that hold one address (`srcset`: a list), on any element. */
const ADDRESS_ATTRIBUTES = new Set(["src", "poster", "background", "data", "action", "formaction"]);
/** The attributes of an SMIL animation that carry values (`values` holds a list). */
const ANIMATION_ATTRIBUTES = new Set(["to", "from", "by", "values"]);
/** The CSS functions that load the address a string inside them names. */
const CSS_LOADING_FUNCTIONS = new Set([
  "url", "src", "image", "image-set", "-webkit-image-set", "cross-fade", "-webkit-cross-fade",
]);
/**
 * The other CSS functions known to hand a loading one only what is written in them: type, gradients,
 * colours and sizes. Any other one there (`var()`, `if()`, `--custom()`, a later one) can hand it an
 * address from anywhere, so the list is of what is allowed.
 */
const CSS_PLAIN_FUNCTION = /^(?:type|(?:-webkit-)?(?:repeating-)?(?:linear|radial|conic)-gradient|rgba?|hsla?|hwb|(?:ok)?(?:lab|lch)|color|color-mix|light-dark|calc|min|max|clamp)$/u;

const CSS_NAME_CHARACTER = /[-\w\u0080-\uffff]/u;
const CSS_HEX = /[\da-f]/iu;
const CSS_SPACE = /[ \t\n]/u;
const CSS_NON_PRINTABLE = /[\x00-\x08\x0b\x0e-\x1f\x7f]/u;
const HTML_SPACE = /[ \t\n\f\r]/u;

/** An address as the URL parser of a browser starts to read it: no tab or line break, no leading control or space. */
const normalizedAddress = (value: string): string => value.replace(/[\t\n\r]/gu, "").replace(/^[\x00-\x20]+/u, "");

/** The rule of a place a browser loads from: everything but `#id` and a `data:` URI. */
function isRemoteReference(value: string): boolean {
  const address = normalizedAddress(value);
  return !address.startsWith("#") && !/^data:/iu.test(address);
}

/** The narrower rule of an animation value: a scheme other than `data:`, or a network path (`//host`). */
function isRemoteAddress(value: string): boolean {
  const address = normalizedAddress(value);
  if (/^data:/iu.test(address)) return false;
  return /^[a-z][a-z\d+.-]*:/iu.test(address) || /^[\\/]{2}/u.test(address);
}

/** The character the CSS escape at `at` (a backslash) stands for, and where the next one starts. */
function readEscape(css: string, at: number): [string, number] {
  let end = at + 1;
  while (end < at + 7 && CSS_HEX.test(css.charAt(end))) end += 1;
  if (end === at + 1) return end < css.length ? [css.charAt(end), end + 1] : ["\ufffd", end];
  const code = Number.parseInt(css.slice(at + 1, end), 16);
  if (CSS_SPACE.test(css.charAt(end))) end += 1;
  const invalid = code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff);
  return [invalid ? "\ufffd" : String.fromCodePoint(code), end];
}

/** The text of the CSS string that opens at `at`, and where it ends. A line break ends a bad one. */
function readString(css: string, at: number): [string, number] {
  const quote = css.charAt(at);
  let text = "";
  let next = at + 1;
  while (next < css.length) {
    const char = css.charAt(next);
    if (char === quote) return [text, next + 1];
    if (char === "\n") break;
    if (char !== "\\") {
      text += char;
      next += 1;
    } else if (css.charAt(next + 1) === "\n") {
      next += 2;
    } else if (next + 1 === css.length) {
      next += 1;
    } else {
      const [escaped, end] = readEscape(css, next);
      text += escaped;
      next = end;
    }
  }
  return [text, next];
}

/** The CSS name that starts at `at`, its escapes read, and where it ends (`at` when there is none). */
function readName(css: string, at: number): [string, number] {
  let name = "";
  let next = at;
  while (next < css.length) {
    const char = css.charAt(next);
    if (CSS_NAME_CHARACTER.test(char)) {
      name += char;
      next += 1;
    } else if (char === "\\" && css.charAt(next + 1) !== "\n") {
      const [escaped, end] = readEscape(css, next);
      name += escaped;
      next = end;
    } else {
      break;
    }
  }
  return [name, next];
}

/**
 * The address of an unquoted `url(`, from `at` to its `)` or the end of the value; undefined for one
 * a browser rejects (a space, a quote or a parenthesis inside it).
 */
function readUnquotedUrl(css: string, at: number): [string | undefined, number] {
  let text = "";
  let spaced = false;
  let next = at;
  while (next < css.length) {
    const char = css.charAt(next);
    if (char === ")") return [text, next + 1];
    if (CSS_SPACE.test(char)) {
      spaced = true;
      next += 1;
      continue;
    }
    if (spaced || char === "\"" || char === "'" || char === "(" || CSS_NON_PRINTABLE.test(char)
      || (char === "\\" && css.charAt(next + 1) === "\n")) return [undefined, next];
    if (char === "\\") {
      const [escaped, end] = readEscape(css, next);
      text += escaped;
      next = end;
    } else {
      text += char;
      next += 1;
    }
  }
  return [text, next];
}

/**
 * The narrower rule of an animation value from a `url()` that cannot be read: true when one of the
 * words left, escapes and comment marks read, is a remote address.
 */
function writesRemoteAddress(css: string): boolean {
  let text = "";
  for (let at = 0; at < css.length;) {
    const [char, end] = css.charAt(at) === "\\" ? readEscape(css, at) : [css.charAt(at), at + 1];
    text += char;
    at = end;
  }
  const read = text.replace(/\/\*|\*\//gu, " ");
  // A tab or a line break separates two words of CSS, and is left out of an address.
  return [read, read.replace(/[\t\n\r]/gu, "")].some((words) => words.split(/[\s,;(){}"']+/u).some(isRemoteAddress));
}

/**
 * True when the CSS of `value` loads an address that `isRemote` says is remote: a `url()`, or a
 * string inside `url()`, `src()`, `image-set()` and their like. Comments, escapes, case and spaces
 * are read as a browser reads them. A function that can hand a loading one an address kept elsewhere
 * (`var()`, `if()`, any unknown one) counts as remote. Where a `url()` cannot be read, `unreadable`
 * answers for the rest of the value.
 */
function cssHoldsRemote(value: string, isRemote: (reference: string) => boolean, unreadable: (rest: string) => boolean): boolean {
  const css = value.replace(/\r\n?|\f/gu, "\n");
  const open: string[] = [];
  let loading = 0;
  let at = 0;
  while (at < css.length) {
    const char = css.charAt(at);
    if (css.startsWith("/*", at)) {
      const end = css.indexOf("*/", at + 2);
      at = end < 0 ? css.length : end + 2;
    } else if (css.startsWith("<!--", at)) {
      at += 4;
    } else if (char === "\"" || char === "'") {
      const [text, end] = readString(css, at);
      // The string of `type()` is a media type.
      if (loading > 0 && open.at(-1) !== "type" && isRemote(text)) return true;
      at = end;
    } else if (char === "(") {
      open.push("");
      at += 1;
    } else if (char === ")") {
      if (CSS_LOADING_FUNCTIONS.has(open.pop() ?? "")) loading -= 1;
      at += 1;
    } else {
      const [name, end] = readName(css, at);
      if (end === at || css.charAt(end) !== "(") {
        at = Math.max(end, at + 1);
        continue;
      }
      const called = name.toLowerCase();
      at = end + 1;
      if (called === "url") {
        let start = at;
        while (CSS_SPACE.test(css.charAt(start))) start += 1;
        if (css.charAt(start) !== "\"" && css.charAt(start) !== "'") {
          const [address, after] = readUnquotedUrl(css, start);
          if (address === undefined) return unreadable(css.slice(start));
          if (isRemote(address)) return true;
          at = after;
          continue;
        }
      }
      if (CSS_LOADING_FUNCTIONS.has(called)) loading += 1;
      else if (loading > 0 && !CSS_PLAIN_FUNCTION.test(called)) return true;
      open.push(called);
    }
  }
  return false;
}

/** The addresses of a `srcset` value, split as a browser does: a comma inside an address does not end it. */
function srcsetAddresses(value: string): string[] {
  const addresses: string[] = [];
  let at = 0;
  while (at < value.length) {
    if (HTML_SPACE.test(value.charAt(at)) || value.charAt(at) === ",") {
      at += 1;
      continue;
    }
    let end = at;
    while (end < value.length && !HTML_SPACE.test(value.charAt(end))) end += 1;
    let last = end;
    while (value.charAt(last - 1) === ",") last -= 1;
    addresses.push(value.slice(at, last));
    at = end;
    // A comma at the end of the address ends the candidate: no descriptor follows.
    if (last < end) continue;
    for (let inParentheses = false; at < value.length; at += 1) {
      const char = value.charAt(at);
      if (char === "(") inParentheses = true;
      else if (char === ")") inParentheses = false;
      else if (char === "," && !inParentheses) break;
    }
  }
  return addresses;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-067
/**
 * True when the attribute `name` of a `tagName` element holds a remote reference: opening the file,
 * or playing its animation, could make a browser request it. The address of a link (`a` element) is
 * followed on a click only, and text that mentions an address is not one.
 */
export function holdsRemoteReference(tagName: string, name: string, value: string): boolean {
  if (CSS_ATTRIBUTES.has(name)) return cssHoldsRemote(value, isRemoteReference, () => true);
  if (name === "href" || name === "xlink:href") {
    return REFERRING_ELEMENTS.has(tagName.toLowerCase()) && isRemoteReference(value);
  }
  if (ADDRESS_ATTRIBUTES.has(name)) return isRemoteReference(value);
  if (name === "srcset") return srcsetAddresses(value).some(isRemoteReference);
  if (!ANIMATION_ATTRIBUTES.has(name)) return false;
  const items = name === "values" ? value.split(";") : [value];
  return items.some((item) => isRemoteAddress(item) || cssHoldsRemote(item, isRemoteAddress, writesRemoteAddress));
}
