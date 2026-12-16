import type { Case } from "./schemaParityCorpus";

/** A seeded generator of random schemas over every 2020-12 keyword, and of random values. */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES = ["string", "number", "integer", "boolean", "null", "array", "object"];
const NAMES = ["a", "b", "c", "ab", "constructor"];
const FORMATS = ["email", "date", "time", "uri", "uuid", "int32", "regex", "nope", "ipv4", "json-pointer"];
const PATTERNS = ["^a", "b$", "^[a-c]+$", "^(a+)+$", "x"];

class Gen {
  constructor(private readonly rnd: () => number) {}
  int(n: number): number { return Math.floor(this.rnd() * n); }
  pick<T>(list: readonly T[]): T { return list[this.int(list.length)] as T; }
  chance(p: number): boolean { return this.rnd() < p; }

  schema(depth: number): unknown {
    if (depth <= 0 || this.chance(0.08)) return this.chance(0.5) ? true : this.chance(0.5) ? false : { type: this.pick(TYPES) };
    const out: Record<string, unknown> = {};
    const sub = (): unknown => this.schema(depth - 1);
    const list = (): unknown[] => Array.from({ length: 1 + this.int(3) }, sub);
    const props = (): Record<string, unknown> => Object.fromEntries(Array.from({ length: 1 + this.int(3) }, () => [this.pick(NAMES), sub()]));
    const keys: Array<() => void> = [
      () => { out.type = this.chance(0.7) ? this.pick(TYPES) : [this.pick(TYPES), this.pick(TYPES)]; },
      () => { out.nullable = this.chance(0.5); },
      () => { out.const = this.value(1); }, () => { out.enum = [this.value(1), this.value(1)]; },
      () => { out.maximum = this.int(5); }, () => { out.minimum = this.int(5) - 1; },
      () => { out.exclusiveMaximum = this.int(5); }, () => { out.exclusiveMinimum = this.int(5) - 1; },
      () => { out.multipleOf = 1 + this.int(3); },
      () => { out.maxLength = this.int(4); }, () => { out.minLength = this.int(4); },
      () => { out.pattern = this.pick(PATTERNS); }, () => { out.format = this.pick(FORMATS); },
      () => { out.maxItems = this.int(3); }, () => { out.minItems = this.int(3); }, () => { out.uniqueItems = this.chance(0.7); },
      () => { out.maxProperties = this.int(3); }, () => { out.minProperties = this.int(3); },
      () => { out.required = Array.from(new Set([this.pick(NAMES), this.pick(NAMES)])); },
      () => { out.not = sub(); }, () => { out.anyOf = list(); }, () => { out.oneOf = list(); }, () => { out.allOf = list(); },
      () => { out.if = sub(); if (this.chance(0.7)) out.then = sub(); if (this.chance(0.7)) out.else = sub(); },
      () => { out.propertyNames = sub(); }, () => { out.properties = props(); },
      () => { out.patternProperties = { [this.pick(PATTERNS)]: sub() }; },
      () => { out.additionalProperties = sub(); },
      () => { out.dependentRequired = { [this.pick(NAMES)]: [this.pick(NAMES)] }; },
      () => { out.dependentSchemas = { [this.pick(NAMES)]: sub() }; },
      () => { out.dependencies = { [this.pick(NAMES)]: this.chance(0.5) ? [this.pick(NAMES)] : sub() }; },
      () => { out.unevaluatedProperties = sub(); }, () => { out.unevaluatedItems = sub(); },
      () => { out.prefixItems = list(); }, () => { out.items = sub(); },
      () => { out.contains = sub(); if (this.chance(0.5)) out.minContains = this.int(3); if (this.chance(0.5)) out.maxContains = this.int(3); },
      () => { out.$defs = { d: sub(), e: sub() }; out.$ref = this.pick(["#/$defs/d", "#/$defs/e", "#"]); },
      () => { out.$anchor = "an"; }, () => { out["x-okf-link"] = {}; },
      () => { out.$dynamicAnchor = "dyn"; }, () => { out.$dynamicRef = "#dyn"; },
    ];
    const count = 1 + this.int(4);
    for (let i = 0; i < count; i++) this.pick(keys)();
    if (depth >= 3 && this.chance(0.3)) out.$id = this.pick(["http://x/s", "urn:x:y", "http://x/dir/s.json"]);
    return out;
  }

  value(depth: number): unknown {
    const kinds = depth > 0 ? 8 : 6;
    switch (this.int(kinds)) {
      case 0: return null;
      case 1: return this.chance(0.5);
      case 2: return this.pick([0, 1, 2, 3, -1, 1.5, 10]);
      case 3: return this.pick(["", "a", "ab", "abc", "aab", "b", "2020-01-01", "a@b.co", "12:00:00Z"]);
      case 4: return this.pick(["a", "b", "x"]);
      case 5: return this.pick([1, "a", true, null]);
      case 6: return Array.from({ length: this.int(4) }, () => this.value(depth - 1));
      default: return Object.fromEntries(Array.from({ length: this.int(4) }, () => [this.pick(NAMES), this.value(depth - 1)]));
    }
  }
}

export function fuzzCases(count: number, seed: number): Case[] {
  const gen = new Gen(mulberry32(seed));
  const cases: Case[] = [];
  for (let i = 0; i < count; i++) {
    const schema = gen.schema(1 + gen.int(3));
    const values = Array.from({ length: 12 }, () => gen.value(2));
    cases.push({ name: `fuzz ${seed}#${i} ${JSON.stringify(schema).slice(0, 300)}`, schema, values });
  }
  return cases;
}
