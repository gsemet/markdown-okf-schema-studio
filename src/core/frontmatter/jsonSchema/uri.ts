/*
 * Written for this project from RFC 3986. Its normalisations reproduce what fast-uri 3.1.9
 * (https://github.com/fastify/fast-uri, BSD-3-Clause) does for ajv 8.20.0; no code of fast-uri is copied.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
/**
 * A small RFC 3986 reference resolver for the `$id` and `$ref` strings of a schema: parse, resolve
 * against a base, and serialise with the normalisations the schema keys rely on (lower-case scheme
 * and host, default port dropped, dot segments removed, unreserved percent-escapes decoded, spaces
 * and other unsafe characters escaped). Nothing here evaluates code.
 */

export interface UriParts {
  scheme?: string;
  authority?: string;
  path: string;
  query?: string;
  fragment?: string;
}

const URI_RE = /^(?:([^:/?#]+):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#([\s\S]*))?$/;
const DEFAULT_PORTS: Record<string, string> = { http: "80", https: "443", ws: "80", wss: "443" };
const UNRESERVED = /[A-Za-z0-9\-._~]/;
const SAFE = /[A-Za-z0-9\-._~!$&'()*+,;=:@/?[\]]/;

export function parseUri(uri: string): UriParts {
  const m = URI_RE.exec(uri) as RegExpExecArray;
  const parts: UriParts = { path: m[3] ?? "" };
  if (m[1] !== undefined) parts.scheme = m[1].toLowerCase();
  if (m[2] !== undefined) parts.authority = m[2];
  if (m[4] !== undefined) parts.query = m[4];
  if (m[5] !== undefined) parts.fragment = m[5];
  return parts;
}

function removeDotSegments(path: string): string {
  const out: string[] = [];
  let input = path;
  while (input.length > 0) {
    if (input.startsWith("../")) input = input.slice(3);
    else if (input.startsWith("./")) input = input.slice(2);
    else if (input.startsWith("/./")) input = input.slice(2);
    else if (input === "/.") input = "/";
    else if (input.startsWith("/../")) {
      input = input.slice(3);
      out.pop();
    } else if (input === "/..") {
      input = "/";
      out.pop();
    } else if (input === "." || input === "..") input = "";
    else {
      const end = input.indexOf("/", input.startsWith("/") ? 1 : 0);
      const seg = end === -1 ? input : input.slice(0, end);
      out.push(seg);
      input = input.slice(seg.length);
    }
  }
  return out.join("");
}

function resolveUri(base: UriParts, ref: UriParts): UriParts {
  const target: UriParts = { path: "" };
  if (ref.scheme !== undefined) {
    Object.assign(target, ref);
    target.path = removeDotSegments(ref.path);
    return target;
  }
  if (ref.authority !== undefined) {
    Object.assign(target, ref);
    target.scheme = base.scheme;
    target.path = removeDotSegments(ref.path);
    return clean(target);
  }
  if (ref.path === "") {
    target.path = base.path;
    if (ref.query !== undefined) target.query = ref.query;
    else target.query = base.query;
  } else {
    if (ref.path.startsWith("/")) target.path = removeDotSegments(ref.path);
    else {
      let merged: string;
      if (base.authority !== undefined && base.path === "") merged = "/" + ref.path;
      else merged = base.path.slice(0, base.path.lastIndexOf("/") + 1) + ref.path;
      target.path = removeDotSegments(merged);
    }
    target.query = ref.query;
  }
  target.authority = base.authority;
  target.scheme = base.scheme;
  target.fragment = ref.fragment;
  return clean(target);
}

function clean(parts: UriParts): UriParts {
  for (const key of Object.keys(parts) as (keyof UriParts)[]) {
    if (parts[key] === undefined) delete parts[key];
  }
  return parts;
}

function escapeUnsafe(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch === "%" && /^%[0-9A-Fa-f]{2}/.test(text.slice(i, i + 3))) {
      const code = parseInt(text.slice(i + 1, i + 3), 16);
      const decoded = String.fromCharCode(code);
      out += UNRESERVED.test(decoded) ? decoded : `%${text.slice(i + 1, i + 3).toUpperCase()}`;
      i += 2;
    } else if (SAFE.test(ch) || ch === "%") out += ch;
    else {
      const cp = text.codePointAt(i) as number;
      const unit = String.fromCodePoint(cp);
      out += encodeURIComponent(unit);
      if (unit.length === 2) i++;
    }
  }
  return out;
}

/** Thrown for a `urn:` identifier without a namespace-specific part, as the serialiser refuses it. */
export function serializeUri(parts: UriParts): string {
  const scheme = parts.scheme;
  if (scheme === "urn" && !/^[^:]+:[^:]/.test(parts.path)) {
    throw new Error("URN without nid cannot be serialized");
  }
  let out = "";
  if (scheme !== undefined) out += `${scheme}:`;
  const http = scheme !== undefined && scheme in DEFAULT_PORTS;
  let path = parts.path;
  if (parts.authority !== undefined) {
    let authority = parts.authority.toLowerCase();
    if (http) {
      const port = /:(\d*)$/.exec(authority);
      if (port && (port[1] === "" || port[1] === DEFAULT_PORTS[scheme as string])) {
        authority = authority.slice(0, port.index);
      }
    }
    out += `//${authority}`;
    if (http && path === "") path = "/";
  }
  if (parts.authority !== undefined || scheme === "file" || /^\//.test(path)) {
    path = removeDotSegments(path);
  }
  out += escapeUnsafe(path);
  if (parts.query !== undefined) out += `?${escapeUnsafe(parts.query)}`;
  if (parts.fragment !== undefined) out += `#${escapeUnsafe(parts.fragment)}`;
  return out;
}

export function resolveUriString(base: string, ref: string): string {
  return serializeUri(resolveUri(parseUri(base), parseUri(ref)));
}
