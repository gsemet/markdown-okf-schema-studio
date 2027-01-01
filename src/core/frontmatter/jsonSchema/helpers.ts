/**
 * Small value helpers of the schema interpreter: deep equality, string length in code points and
 * JSON pointer escaping.
 *
 * `ucs2Length` is derived from `ucs2-length.ts` of @cfworker/json-schema 4.1.8
 * (https://github.com/cfworker/cfworker, MIT licence, Copyright (c) 2020 Jeremy Danyow), itself after
 * https://github.com/bestiejs/punycode.js `punycode.ucs2.decode`. `deepEqual` is derived from
 * fast-deep-equal 3.1.5 (https://github.com/epoberezkin/fast-deep-equal, MIT licence, Copyright (c)
 * 2017 Evgeny Poberezkin), the equality ajv uses. `unescapeFragment` follows lib/compile/util.ts
 * of ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny
 * Poberezkin). The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */

/** Length of a string counted in code points (a surrogate pair counts for one). */
export function ucs2Length(s: string): number {
  let result = 0;
  const length = s.length;
  let index = 0;
  let charCode: number;
  while (index < length) {
    result++;
    charCode = s.charCodeAt(index++);
    if (charCode >= 0xd800 && charCode <= 0xdbff && index < length) {
      charCode = s.charCodeAt(index);
      if ((charCode & 0xfc00) === 0xdc00) index++;
    }
  }
  return result;
}

// @implements_req SwRS-MDOKFSTUDIO-FM-018
/** Deep equality of JSON values, where NaN equals NaN and key order is ignored. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a && b && typeof a === "object" && typeof b === "object") {
    // The prototypes, not `constructor`, which a document may hold as a field.
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
    if (Array.isArray(a)) {
      const other = b as unknown[];
      if (a.length !== other.length) return false;
      for (let i = a.length; i-- !== 0; ) if (!deepEqual(a[i], other[i])) return false;
      return true;
    }
    if (a instanceof RegExp && b instanceof RegExp) {
      return a.source === b.source && a.flags === b.flags;
    }
    // A document may hold a field named `valueOf` or `toString`: only two functions are called.
    const other = b as object;
    if (a.valueOf !== Object.prototype.valueOf && typeof a.valueOf === "function" && typeof other.valueOf === "function") {
      return a.valueOf() === other.valueOf();
    }
    if (a.toString !== Object.prototype.toString && typeof a.toString === "function" && typeof other.toString === "function") {
      return a.toString() === other.toString();
    }
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (let i = keys.length; i-- !== 0; ) {
      if (!Object.prototype.hasOwnProperty.call(b, keys[i] as string)) return false;
    }
    for (let i = keys.length; i-- !== 0; ) {
      const key = keys[i] as string;
      if (!deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) {
        return false;
      }
    }
    return true;
  }
  return a !== a && b !== b;
}

// @implements_req SwRS-MDOKFSTUDIO-FM-018
/** The value of a field the document holds itself: a name such as `constructor` is absent unless written. */
export function fieldValue(data: unknown, name: string): unknown {
  return Object.hasOwn(data as object, name) ? (data as Record<string, unknown>)[name] : undefined;
}

/** A property name or index as one JSON pointer segment of an instance path. */
export function pointerSegment(key: string | number): string {
  return typeof key === "number" ? `/${key}` : `/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`;
}

export function unescapeFragment(str: string): string {
  return unescapePointer(decodeURIComponent(str));
}

export function unescapePointer(str: string): string {
  return str.replace(/~1/g, "/").replace(/~0/g, "~");
}
