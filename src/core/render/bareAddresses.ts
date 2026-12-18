/**
 * The bare addresses of a text that become links, GFM autolink-extension style: `http(s)://` and
 * `www.` web addresses, e-mail addresses, `mailto:` and `xmpp:` addresses. One left-to-right reading
 * serves the renderer (`autolinkBareUrls`) and the comment code, so a comment marker is never put
 * inside what the renderer links.
 *
 * An e-mail address is a link only if both hold: its last character is a letter (`lodash@4.17.21` is
 * text), and the first character after its `@` is not a digit (`react@19.0.0-rc` and `pkg@1.x` are
 * text). The second rule is stricter than GitHub, which links those two; it also keeps `ana@163.com`
 * from being linked, because no version number can be told from a domain by its shape. The bare
 * `mailto:` and `xmpp:` forms read the same domain, so they follow both rules.
 */

const BEFORE_BLOCKS_START = /[\p{L}\p{N}_@/.-]/u;
const WEB_ADDRESS = /(?:https?:\/\/|www\.)[^\s<>-]+/iuy;
const WEB_HOST = /^(?:https?:\/\/[\p{L}\p{N}]|www\.[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+)/iu;
const SCHEME = /(?:mailto:|xmpp:)/iuy;

// @implements_req SwRS-MDOKFSTUDIO-GFM-013
/** An address found in a text: where it starts, what is shown, and where a click goes. */
export interface BareAddress {
  readonly index: number;
  readonly text: string;
  readonly url: string;
}

/** Drops trailing sentence punctuation and unbalanced closing parentheses from a URL candidate. */
function trimBareUrl(url: string): string {
  let opens = 0;
  let closes = 0;
  for (let index = 0; index < url.length; index += 1) {
    if (url[index] === "(") opens += 1;
    else if (url[index] === ")") closes += 1;
  }
  let end = url.length;
  while (end > 0) {
    const last = url[end - 1];
    if (last === ")") {
      if (closes <= opens) break;
      closes -= 1;
      end -= 1;
    } else if ("?!.,:;*_~'\"".includes(last)) {
      end -= 1;
    } else {
      break;
    }
  }
  return url.slice(0, end);
}

function isLocalChar(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
    || code === 46 || code === 45 || code === 95 || code === 43;
}

function isDomainChar(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
    || code === 45 || code === 95;
}

function isLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

/**
 * The end of the domain of an e-mail address whose `@` is at `at`: parts of letters, digits, `-` and
 * `_` separated by single dots, at least one dot, the last character a letter. A dot at the end is
 * not part of it. -1 when there is no such domain, and when the first character after the `@` is an
 * ASCII digit: a version number (`pkg@1.x`) is not an address.
 */
function domainEnd(value: string, at: number): number {
  let index = at + 1;
  const first = value.charCodeAt(index);
  if (first >= 48 && first <= 57) return -1;
  let end = -1;
  let dots = 0;
  for (;;) {
    const partStart = index;
    while (index < value.length && isDomainChar(value.charCodeAt(index))) index += 1;
    if (index === partStart) break;
    end = index;
    if (value[index] === "." && index + 1 < value.length && isDomainChar(value.charCodeAt(index + 1))) {
      dots += 1;
      index += 1;
    } else {
      break;
    }
  }
  if (end < 0 || dots === 0 || !isLetter(value.charCodeAt(end - 1))) return -1;
  return end;
}

/** The end of the optional `/resource` of an `xmpp:` address: letters, digits, `@` and `.`, no dot at the end. */
function resourceEnd(value: string, end: number): number {
  if (value[end] !== "/") return end;
  let index = end + 1;
  while (index < value.length) {
    const code = value.charCodeAt(index);
    if (!(isDomainChar(code) && code !== 45 && code !== 95) && code !== 64 && code !== 46) break;
    index += 1;
  }
  while (index > end + 1 && value[index - 1] === ".") index -= 1;
  return index > end + 1 ? index : end;
}

/** The e-mail address of `value` whose local part starts at `start` and whose `@` is at `at`, or -1. */
function emailEnd(value: string, start: number, at: number): number {
  if (at <= start) return -1;
  return domainEnd(value, at);
}

/** The end of the local part that starts at `start` (the position of the first non-local character). */
function localEnd(value: string, start: number): number {
  let index = start;
  while (index < value.length && isLocalChar(value.charCodeAt(index))) index += 1;
  return index;
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-013
/**
 * The bare addresses of a text, in order, with their offsets. Reads the text once from left to right:
 * what an address consumes is not read again, and a web address that is refused is not read for web
 * addresses again, so the time stays linear.
 */
export function bareAddresses(value: string): BareAddress[] {
  const found: BareAddress[] = [];
  let runStart = 0;
  let webBlockedUntil = 0;
  let index = 0;
  while (index < value.length) {
    const code = value.charCodeAt(index);
    // The local part of an e-mail address ends at the `@`: it is read before the run restarts.
    const localStart = runStart;
    if (!isLocalChar(code)) runStart = index + 1;
    const lower = code | 32;
    const startsAddress = (lower === 104 || lower === 119 || lower === 109 || lower === 120)
      && (index === 0 || !BEFORE_BLOCKS_START.test(value[index - 1]));
    if (startsAddress && index >= webBlockedUntil) {
      WEB_ADDRESS.lastIndex = index;
      const web = lower === 104 || lower === 119 ? WEB_ADDRESS.exec(value) : null;
      if (web) {
        const text = trimBareUrl(web[0]);
        if (WEB_HOST.test(text)) {
          found.push({ index, text, url: /^www\./iu.test(text) ? `http://${text}` : text });
          index += text.length;
          runStart = index;
          continue;
        }
        webBlockedUntil = index + web[0].length;
      }
    }
    if (startsAddress && (lower === 109 || lower === 120)) {
      SCHEME.lastIndex = index;
      const scheme = SCHEME.exec(value);
      if (scheme) {
        const local = index + scheme[0].length;
        const at = localEnd(value, local);
        if (value[at] === "@") {
          let end = emailEnd(value, local, at);
          if (end > 0) {
            if (lower === 120) end = resourceEnd(value, end);
            found.push({ index, text: value.slice(index, end), url: value.slice(index, end) });
            index = end;
            runStart = index;
            continue;
          }
        }
      }
    }
    if (code === 64) {
      const end = emailEnd(value, localStart, index);
      if (end > 0) {
        const text = value.slice(localStart, end);
        found.push({ index: localStart, text, url: `mailto:${text}` });
        index = end;
        runStart = index;
        continue;
      }
    }
    index += 1;
  }
  return found;
}
