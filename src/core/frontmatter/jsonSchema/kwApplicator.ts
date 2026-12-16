// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * the keywords of lib/vocabularies/applicator (allOf, anyOf, oneOf, not, if, propertyNames, dependencies) and lib/vocabularies/validation/dependentRequired.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { mergeEvaluated, mergeIntoIt, mergeItems, mergeProps } from "./evaluated";
import type { Merge } from "./evaluated";
import { error } from "./types";
import type { Check, Compiled, Evaluated, It, KCtx, KeywordDef, Runtime } from "./types";

/**
 * The keywords that combine schemas (`allOf`, `anyOf`, `oneOf`, `not`, `if`) and the ones that
 * apply them to the keys of an object (`propertyNames`, `dependencies`, `dependentRequired`,
 * `dependentSchemas`), in the order of errors of the previous validator.
 */

export function run(sub: Compiled, data: unknown, path: string, rt: Runtime, ev: Evaluated | undefined): boolean {
  return sub.fn ? sub.fn(data, path, rt, ev) : true;
}

/** Merges what a branch evaluated when it is valid, if anything still needs tracking. */
function mergeValid(it: It, sub: Compiled, unconditional = false): Merge | false {
  if (it.props !== true || it.items !== true) return mergeIntoIt(it, sub, true, unconditional);
  return false;
}

/** Runs a branch on a scratch set, and merges the set into `ev` when `when` allows. */
function runBranch(
  sub: Compiled,
  merged: Merge | false,
  data: unknown,
  path: string,
  rt: Runtime,
  ev: Evaluated | undefined,
): { ok: boolean; scratch: Evaluated | undefined } {
  const scratch = merged && ev ? {} : undefined;
  const ok = run(sub, data, path, rt, scratch);
  // A set the parent shares with the branch keeps what the branch wrote, valid or not.
  if (merged && scratch && ev) {
    if (merged.aliasProps) mergeProps(ev, scratch);
    if (merged.aliasItems) mergeItems(ev, scratch);
  }
  return { ok, scratch };
}

function inQuick<T>(rt: Runtime, fn: () => T): T {
  const saved = rt.quick;
  rt.quick = true;
  try {
    return fn();
  } finally {
    rt.quick = saved;
  }
}

const allOf: KeywordDef = {
  schemaType: "array",
  build(c: KCtx): Check | undefined {
    const subs: Compiled[] = [];
    for (const schema of c.schema as unknown[]) {
      if (c.it.alwaysValid(schema)) continue;
      const sub = c.it.sub(schema);
      mergeIntoIt(c.it, sub, false);
      subs.push(sub);
    }
    return (data, path, rt, ev) => {
      for (const sub of subs) {
        const before = rt.errors.length;
        run(sub, data, path, rt, ev);
        if (rt.quick && rt.errors.length > before) return;
      }
    };
  },
};

const anyOf: KeywordDef = {
  schemaType: "array",
  build(c: KCtx): Check {
    const branches = (c.schema as unknown[]).map((schema) => {
      const sub = c.it.sub(schema);
      return { sub, merged: mergeValid(c.it, sub, true) };
    });
    return (data, path, rt, ev) => {
      const start = rt.errors.length;
      let valid = false;
      for (const { sub, merged } of branches) {
        const { ok, scratch } = runBranch(sub, merged, data, path, rt, ev);
        valid = valid || ok;
        if (ok && scratch && ev) mergeEvaluated(ev, scratch);
        if (!merged && valid) break;
      }
      if (valid) rt.errors.length = start;
      else rt.errors.push(error(path, "anyOf", "must match a schema in anyOf"));
    };
  },
};

const oneOf: KeywordDef = {
  schemaType: "array",
  build(c: KCtx): Check {
    const branches = (c.schema as unknown[]).map((schema, index) => {
      const always = c.it.alwaysValid(schema);
      if (always) return { sub: undefined, merged: false as Merge | false };
      const sub = c.it.sub(schema);
      // From the third branch on, the code of a branch sits in the else of the test before it.
      return { sub, merged: mergeIntoIt(c.it, sub, true, index <= 1) as Merge | false };
    });
    return (data, path, rt, ev) => {
      const start = rt.errors.length;
      let valid = false;
      let passing: unknown = null;
      let stopped = false;
      branches.forEach(({ sub, merged }, i) => {
        // Ajv nests each later branch in the else of the previous test: after a second match, none runs.
        if (stopped) return;
        let ok = true;
        let scratch: Evaluated | undefined;
        if (sub) ({ ok, scratch } = runBranch(sub, merged, data, path, rt, ev));
        if (i > 0 && ok && valid) {
          valid = false;
          passing = [passing, i];
          stopped = true;
        } else if (ok) {
          valid = true;
          passing = i;
          if (scratch && ev) mergeEvaluated(ev, scratch);
        }
      });
      if (valid) rt.errors.length = start;
      else {
        rt.errors.push(error(path, "oneOf", "must match exactly one schema in oneOf", { passingSchemas: passing }));
      }
    };
  },
};

const not: KeywordDef = {
  schemaType: ["object", "boolean"],
  build(c: KCtx): Check {
    if (c.it.alwaysValid(c.schema)) {
      return (_data, path, rt) => {
        rt.errors.push(error(path, "not", "must NOT be valid"));
      };
    }
    const sub = c.it.sub(c.schema);
    return (data, path, rt) => {
      const start = rt.errors.length;
      const ok = inQuick(rt, () => run(sub, data, path, rt, undefined));
      rt.errors.length = start;
      if (ok) rt.errors.push(error(path, "not", "must NOT be valid"));
    };
  },
};

const ifKeyword: KeywordDef = {
  schemaType: ["object", "boolean"],
  build(c: KCtx): Check | undefined {
    const { it, parent } = c;
    const hasThen = parent.then !== undefined && !it.alwaysValid(parent.then);
    const hasElse = parent.else !== undefined && !it.alwaysValid(parent.else);
    if (!hasThen && !hasElse) return undefined;
    const ifSub = it.sub(c.schema);
    mergeIntoIt(it, ifSub, false);
    let thenSub: Compiled | undefined;
    let elseSub: Compiled | undefined;
    let thenMerged: Merge | false = false;
    let elseMerged: Merge | false = false;
    if (hasThen) {
      thenSub = it.sub(parent.then);
      thenMerged = mergeValid(it, thenSub);
    }
    if (hasElse) {
      elseSub = it.sub(parent.else);
      elseMerged = mergeValid(it, elseSub);
    }
    const clauses = [thenSub, elseSub].filter((sub): sub is Compiled => sub !== undefined);
    const clauseProps = clauses.some((sub) => sub.props !== undefined);
    const clauseItems = clauses.some((sub) => sub.items !== undefined);
    return (data, path, rt, ev) => {
      const start = rt.errors.length;
      // What the condition evaluated joins the clause that runs, as the previous validator joined it.
      const ifScratch: Evaluated | undefined = ev ? {} : undefined;
      const ifOk = inQuick(rt, () => run(ifSub, data, path, rt, ifScratch));
      rt.errors.length = start;
      if (ev && ifScratch) {
        const isObject = typeof data === "object" && data !== null && !Array.isArray(data);
        if (ifSub.props === "dynamic" && !ifSub.propsRaw && ifScratch.props === undefined && isObject) {
          ev.propsLost = true;
        }
        if (!clauseProps) mergeProps(ev, ifScratch);
        if (!clauseItems) mergeItems(ev, ifScratch);
      }
      let clause: string | undefined;
      let valid = true;
      const joinIf = (): void => {
        if (!ev || !ifScratch) return;
        if (clauseProps) mergeProps(ev, ifScratch);
        if (clauseItems) mergeItems(ev, ifScratch);
      };
      const apply = (sub: Compiled, merged: Merge | false, name: string): void => {
        clause = name;
        const { ok, scratch } = runBranch(sub, merged, data, path, rt, ev);
        valid = ok;
        if (ok && scratch && ev) mergeEvaluated(ev, scratch);
        if (ok && ev && ifScratch) {
          if (clauseProps && sub.props !== undefined) mergeProps(ev, ifScratch);
          if (clauseItems && sub.items !== undefined) mergeItems(ev, ifScratch);
        }
      };
      if (ifOk) {
        if (thenSub) apply(thenSub, thenMerged, "then");
        else joinIf();
      } else if (elseSub) apply(elseSub, elseMerged, "else");
      if (!valid) {
        rt.errors.push(
          error(path, "if", `must match "${clause}" schema`, { failingKeyword: clause }),
        );
      }
    };
  },
};

const propertyNames: KeywordDef = {
  schemaType: ["object", "boolean"],
  build(c: KCtx): Check | undefined {
    if (c.it.alwaysValid(c.schema)) return undefined;
    const sub = c.it.sub(c.schema);
    return (data, path, rt) => {
      let seen = false;
      for (const key in data as object) {
        seen = true;
        const ok = run(sub, key, path, rt, undefined);
        if (!ok) {
          rt.errors.push(error(path, "propertyNames", "property name must be valid", { propertyName: key }));
          if (rt.quick) return;
        }
      }
      // In a quick schema the rest sits in a block guarded by a flag that no key ever set.
      if (rt.quick && !seen) return "stop";
    };
  },
};

function has(data: unknown, key: string): boolean {
  return (data as Record<string, unknown>)[key] !== undefined;
}

function dependencyMessage(deps: string[], property: string): string {
  return `must have ${deps.length === 1 ? "property" : "properties"} ${deps.join(", ")} when property ${property} is present`;
}

function propertyDeps(keyword: string, deps: Record<string, string[]>): Check | undefined {
  const entries = Object.keys(deps)
    .map((property) => [property, deps[property] as string[]] as const)
    .filter(([, list]) => list.length > 0);
  if (Object.keys(deps).length === 0) return undefined;
  return (data, path, rt) => {
    for (const [property, list] of entries) {
      if (!has(data, property)) continue;
      for (const dep of list) {
        if ((data as Record<string, unknown>)[dep] === undefined) {
          rt.errors.push(
            error(path, keyword, dependencyMessage(list, property), {
              property,
              missingProperty: dep,
              depsCount: list.length,
              deps: list.join(", "),
            }),
          );
        }
      }
    }
  };
}

function schemaDeps(c: KCtx, deps: Record<string, unknown>): Check | undefined {
  const items: Array<{ property: string; sub: Compiled; merged: Merge | false }> = [];
  for (const property in deps) {
    if (c.it.alwaysValid(deps[property])) continue;
    const sub = c.it.sub(deps[property]);
    items.push({ property, sub, merged: mergeValid(c.it, sub) });
  }
  if (items.length === 0) return undefined;
  return (data, path, rt, ev) => {
    for (const { property, sub, merged } of items) {
      if (!has(data, property)) continue;
      const before = rt.errors.length;
      const { ok, scratch } = runBranch(sub, merged, data, path, rt, ev);
      if (ok && scratch && ev) mergeEvaluated(ev, scratch);
      if (rt.quick && rt.errors.length > before) return;
    }
  };
}

function combine(...checks: Array<Check | undefined>): Check | undefined {
  const list = checks.filter((check): check is Check => check !== undefined);
  if (list.length === 0) return undefined;
  return (data, path, rt, ev) => {
    for (const check of list) {
      const before = rt.errors.length;
      check(data, path, rt, ev);
      if (rt.quick && rt.errors.length > before) return;
    }
  };
}

const dependencies: KeywordDef = {
  schemaType: "object",
  build(c: KCtx): Check | undefined {
    const props: Record<string, string[]> = {};
    const schemas: Record<string, unknown> = {};
    for (const key in c.schema as object) {
      if (key === "__proto__") continue;
      const value = (c.schema as Record<string, unknown>)[key];
      if (Array.isArray(value)) props[key] = value as string[];
      else schemas[key] = value;
    }
    const first = propertyDeps("dependencies", props);
    return combine(first, schemaDeps(c, schemas));
  },
};

const dependentRequired: KeywordDef = {
  schemaType: "object",
  build: (c: KCtx) => propertyDeps("dependentRequired", c.schema as Record<string, string[]>),
};

const dependentSchemas: KeywordDef = {
  schemaType: "object",
  build: (c: KCtx) => schemaDeps(c, c.schema as Record<string, unknown>),
};

export const applicatorKeywords: Record<string, KeywordDef> = {
  allOf,
  anyOf,
  oneOf,
  not,
  if: ifKeyword,
  then: {},
  else: {},
  propertyNames,
  dependencies,
  dependentRequired,
  dependentSchemas,
};

