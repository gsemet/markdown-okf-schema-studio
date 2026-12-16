// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * lib/vocabularies/applicator (properties, patternProperties, additionalProperties) and lib/vocabularies/unevaluated/unevaluatedProperties.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { markAllProps, markProp, mergeKind } from "./evaluated";
import { pointerSegment } from "./helpers";
import { RULE_KEYWORDS } from "./ruleNames";
import { run } from "./kwApplicator";
import { usePattern } from "./kwValue";
import { error } from "./types";
import type { Check, Compiled, KCtx, KeywordDef } from "./types";

/**
 * The keywords that apply schemas to the properties of an object: `properties`,
 * `patternProperties`, `additionalProperties` and `unevaluatedProperties`, with the bookkeeping of
 * the properties each one evaluated.
 */

const schemaKeys = (schema: unknown): string[] =>
  schema ? Object.keys(schema as object).filter((key) => key !== "__proto__") : [];

const properties: KeywordDef = {
  schemaType: "object",
  build(c: KCtx): Check | undefined {
    const { it } = c;
    const map = c.schema as Record<string, unknown>;
    const names = schemaKeys(map);
    if (names.length && it.props !== true) {
      it.props = mergeKind("static", it.props, false);
      c.mark((_data, ev) => {
        for (const name of names) markProp(ev, name);
      });
    }
    const subs: Array<{ name: string; sub: Compiled }> = [];
    for (const name of names) {
      if (it.alwaysValid(map[name])) continue;
      subs.push({ name, sub: it.sub(map[name]) });
    }
    if (subs.length === 0) return undefined;
    return (data, path, rt) => {
      for (const { name, sub } of subs) {
        const value = (data as Record<string, unknown>)[name];
        if (value === undefined) continue;
        const before = rt.errors.length;
        run(sub, value, path + pointerSegment(name), rt, undefined);
        if (rt.quick && rt.errors.length > before) return;
      }
    };
  },
};

/** True when a schema holds only keywords the previous validator turned into no code at all. */
function codeless(schema: unknown): boolean {
  if (typeof schema !== "object" || schema === null) return false;
  return Object.keys(schema).every((key) => !RULE_KEYWORDS[key] || key === "x-okf-link" || key === "$comment");
}

const patternProperties: KeywordDef = {
  schemaType: "object",
  build(c: KCtx): Check | undefined {
    const { it } = c;
    const map = c.schema as Record<string, unknown>;
    const patterns = schemaKeys(map);
    const alwaysValid = patterns.filter((p) => it.alwaysValid(map[p]));
    if (patterns.length === 0 || (alwaysValid.length === patterns.length && it.props === true)) return undefined;
    const tracked = it.props !== true;
    // With nothing tracked and no code in any sub-schema, the previous validator dropped the whole loop.
    const noLoop = !tracked && patterns.every((p) => alwaysValid.includes(p) || codeless(map[p]));
    // A set a conditional merge made run-time may still be undefined here: the write then throws.
    const mayBeUndefined = it.props === "dynamic" && it.propsRaw;
    if (tracked) it.props = "dynamic";
    if (mayBeUndefined) it.ownTracking = true;
    const entries = patterns.map((pattern) => {
      const rx = usePattern(pattern);
      const sub = alwaysValid.includes(pattern) ? undefined : it.sub(map[pattern]);
      return { rx, sub };
    });
    return (data, path, rt, ev) => {
      if (noLoop && !rt.quick) return;
      const start = rt.errors.length;
      // The tracking code creates its set before looking at any key.
      if (tracked && !mayBeUndefined && ev && ev.props !== true) ev.props ??= {};
      let lastValid = true;
      for (const { rx, sub } of entries) {
        lastValid = true;
        for (const key in data as object) {
          if (!rx.test(key)) continue;
          if (sub) {
            const before = rt.errors.length;
            lastValid = run(sub, (data as Record<string, unknown>)[key], path + pointerSegment(key), rt, undefined);
            if (!tracked && rt.quick && rt.errors.length > before) return;
          }
          if (tracked) {
            if (mayBeUndefined && ev?.props === undefined) {
              throw new TypeError(`Cannot set properties of undefined (setting '${key}')`);
            }
            markProp(ev, key);
          }
        }
        if (rt.quick && !lastValid) return;
      }
      if (rt.quick && rt.errors.length > start && lastValid) return "go";
    };
  },
};

const additionalProperties: KeywordDef = {
  schemaType: ["boolean", "object"],
  allowUndefined: true,
  build(c: KCtx): Check | undefined {
    const { it, parent } = c;
    const schema = c.schema as unknown;
    it.props = true;
    c.mark((_data, ev) => markAllProps(ev));
    if (it.alwaysValid(schema)) return undefined;
    const props = schemaKeys(parent.properties);
    const patProps = schemaKeys(parent.patternProperties);
    const matchers = patProps.map((p) => usePattern(p));
    const sub: Compiled | undefined = schema === false ? undefined : it.sub(schema);
    const isDefined = (key: string): boolean => {
      let defined = false;
      if (props.length > 8) defined = Object.prototype.hasOwnProperty.call(parent.properties, key);
      else if (props.length) defined = props.includes(key);
      return defined || matchers.some((rx) => rx.test(key));
    };
    const filtered = props.length > 0 || patProps.length > 0;
    return (data, path, rt) => {
      for (const key in data as object) {
        if (filtered && isDefined(key)) continue;
        const before = rt.errors.length;
        if (schema === false) {
          rt.errors.push(
            error(path, "additionalProperties", "must NOT have additional properties", { additionalProperty: key }),
          );
        } else if (sub) {
          run(sub, (data as Record<string, unknown>)[key], path + pointerSegment(key), rt, undefined);
        }
        if (rt.quick && rt.errors.length > before) return;
      }
    };
  },
};

const unevaluatedProperties: KeywordDef = {
  schemaType: ["boolean", "object"],
  build(c: KCtx): Check | undefined {
    const { it } = c;
    const schema = c.schema as unknown;
    const kind = it.props;
    const raw = it.propsRaw;
    let check: Check | undefined;
    if (kind !== true) {
      const sub: Compiled | undefined =
        schema === false || it.alwaysValid(schema) ? undefined : it.sub(schema);
      check = (data, path, rt, ev) => {
        const set = ev?.props;
        if (kind === "dynamic" && set === true) return;
        for (const key in data as object) {
          if (kind === "dynamic") {
            const looked = set === undefined && !raw && !ev?.propsLost ? {} : (set as Record<string, true>);
            if (looked?.[key]) continue;
          } else if (kind === "static" && set && Object.prototype.hasOwnProperty.call(set, key)) continue;
          const before = rt.errors.length;
          if (schema === false) {
            rt.errors.push(
              error(path, "unevaluatedProperties", "must NOT have unevaluated properties", {
                unevaluatedProperty: key,
              }),
            );
          } else if (sub) {
            run(sub, (data as Record<string, unknown>)[key], path + pointerSegment(key), rt, undefined);
          }
          if (rt.quick && rt.errors.length > before) return;
        }
      };
    }
    it.props = true;
    return check;
  },
};

export const propsKeywords: Record<string, KeywordDef> = {
  properties,
  patternProperties,
  additionalProperties,
  unevaluatedProperties,
};
