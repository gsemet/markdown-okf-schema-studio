// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * the order of the keyword groups, the type check and the quick mode of lib/compile/validate/index.ts and lib/compile/rules.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { mergeEvaluated, markAllItems, markAllProps } from "./evaluated";
import { GROUPS, KEYWORDS } from "./keywords";
import { getFullPath, resolveUrl, schemaHasRulesButRef } from "./resolve";
import { RULE_KEYWORDS } from "./ruleNames";
import { getSchemaTypes, matchesType } from "./typeCheck";
import { Env, error } from "./types";
import type {
  Check,
  Compiled,
  Evaluated,
  It,
  KCtx,
  KeywordDef,
  Kind,
  Registry,
  SchemaObject,
  ValidateNode,
} from "./types";

/**
 * Turns a schema into a tree of closures, one per schema object, in the order the previous
 * validator ran its keywords: the type check first, then the keywords of each type group, so that
 * the errors come in the same order. Nothing is generated or evaluated as code.
 */

const hasOwn = (object: object, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key);

function validSchemaType(value: unknown, schemaType: string | string[], allowUndefined = false): boolean {
  const types = typeof schemaType === "string" ? [schemaType] : schemaType;
  return (
    !types.length ||
    types.some((st) =>
      st === "array"
        ? Array.isArray(value)
        : st === "object"
          ? value && typeof value === "object" && !Array.isArray(value)
          : typeof value === st || (allowUndefined && typeof value === "undefined"),
    )
  );
}

/** True when the schema holds a keyword that produces a check. */
export function schemaHasRules(schema: unknown): boolean {
  for (const key in schema as object) if (RULE_KEYWORDS[key]) return true;
  return false;
}

function alwaysValidSchema(schema: unknown): boolean {
  if (typeof schema === "boolean") return schema;
  if (Object.keys(schema as object).length === 0) return true;
  return !schemaHasRules(schema);
}

const falseSchema: ValidateNode = (_data, path, rt) => {
  rt.errors.push(error(path, "false schema", "boolean schema is false"));
  return false;
};

class ItImpl implements It {
  schema: SchemaObject;
  env: Env;
  baseId: string;
  rootId: string;
  isUnitRoot: boolean;
  props: Kind = undefined;
  items: Kind = undefined;
  propsRaw = false;
  ownTracking = false;
  itemsRaw = false;
  reg: Registry;
  marks: Array<(data: unknown, ev: Evaluated | undefined) => void> = [];

  constructor(init: {
    schema: SchemaObject;
    env: Env;
    baseId: string;
    rootId: string;
    isUnitRoot: boolean;
    reg: Registry;
  }) {
    this.schema = init.schema;
    this.env = init.env;
    this.baseId = init.baseId;
    this.rootId = init.rootId;
    this.isUnitRoot = init.isUnitRoot;
    this.reg = init.reg;
  }

  sub(schema: unknown): Compiled {
    if (typeof schema === "boolean" || !schemaHasRules(schema)) {
      return { fn: schema === false ? falseSchema : undefined, props: undefined, items: undefined };
    }
    const child = new ItImpl({
      schema: schema as SchemaObject,
      env: this.env,
      baseId: this.baseId,
      rootId: this.rootId,
      isUnitRoot: false,
      reg: this.reg,
    });
    return buildNode(child);
  }

  alwaysValid(schema: unknown): boolean {
    return alwaysValidSchema(schema);
  }
}

interface Segment {
  type: string | undefined;
  steps: Check[];
  elseError: Check | undefined;
}

function buildKeyword(it: ItImpl, keyword: string, def: KeywordDef, ruleType: string | undefined): Check | undefined {
  const deps = def.dependencies;
  if (deps?.some((dep) => !hasOwn(it.schema, dep))) {
    throw new Error(`parent schema must have dependencies of ${keyword}: ${deps.join(",")}`);
  }
  const value = it.schema[keyword];
  if (def.schemaType !== undefined && !validSchemaType(value, def.schemaType, def.allowUndefined)) {
    throw new Error(`${keyword} value must be ${JSON.stringify([def.schemaType].flat())}`);
  }
  if (!def.build) return undefined;
  const ctx: KCtx = {
    it,
    keyword,
    schema: value,
    parent: it.schema,
    ruleType,
    mark: (fn) => it.marks.push(fn),
  };
  return def.build(ctx);
}

function buildNode(it: ItImpl): Compiled {
  const { schema } = it;
  if (!it.isUnitRoot) {
    const id = schema.$id;
    if (id) it.baseId = resolveUrl(it.baseId, id);
    if (schema.$async && !it.env.isAsync) throw new Error("async schema in sync schema");
  }
  const types = getSchemaTypes(schema);
  const typeError: Check = (_data, path, rt) => {
    rt.errors.push(error(path, "type", `must be ${schema.type}`, { type: schema.type }));
  };
  const groupHasRules = (keywords: string[]): boolean => keywords.some((kw) => schema[kw] !== undefined);
  const first = types[0] as string;
  const ownGroupType = types.length === 1 && GROUPS.some((g) => g.type === first && groupHasRules(g.keywords));
  const checkTypes = types.length > 0 && !ownGroupType;
  const segments: Segment[] = [];
  if (schema.$ref && !schemaHasRulesButRef(schema)) {
    const ref = KEYWORDS.$ref as KeywordDef;
    const step = buildKeyword(it, "$ref", ref, undefined);
    segments.push({ type: undefined, steps: step ? [step] : [], elseError: undefined });
  } else {
    for (const group of GROUPS) {
      if (!groupHasRules(group.keywords)) continue;
      const steps: Check[] = [];
      for (const keyword of group.keywords) {
        if (schema[keyword] === undefined) continue;
        const step = buildKeyword(it, keyword, KEYWORDS[keyword] as KeywordDef, group.type);
        if (step) steps.push(step);
      }
      const elseError = types.length === 1 && types[0] === group.type && !checkTypes ? typeError : undefined;
      segments.push({ type: group.type, steps, elseError });
    }
  }
  const hasOwnEvaluated =
    schema.unevaluatedProperties !== undefined || schema.unevaluatedItems !== undefined || it.ownTracking;
  const { marks } = it;
  const finish = (): Compiled => {
    const props = it.props;
    const items = it.items;
    const fn: ValidateNode = (data, path, rt, ev) => {
      const start = rt.errors.length;
      const quick = rt.quick;
      const target: Evaluated | undefined = hasOwnEvaluated ? {} : ev;
      for (const mark of marks) mark(data, target);
      if (checkTypes && !types.some((t) => matchesType(t, data))) typeError(data, path, rt, target);
      for (const segment of segments) {
        if (segment.type === undefined || matchesType(segment.type, data)) {
          for (const step of segment.steps) {
            const before = rt.errors.length;
            const result = step(data, path, rt, target);
            if (result === "stop") break;
            if (quick && rt.errors.length > before && result !== "go") break;
          }
        } else if (segment.elseError) segment.elseError(data, path, rt, target);
        if (quick && rt.errors.length > start) break;
      }
      if (hasOwnEvaluated && ev && target) {
        if (props === true) markAllProps(target);
        if (items === true) markAllItems(target);
        mergeEvaluated(ev, target);
      }
      return rt.errors.length === start;
    };
    return { fn, props, items, propsRaw: it.propsRaw, itemsRaw: it.itemsRaw };
  };
  return finish();
}

/** Compiles one unit of the registry: the root schema, a referenced schema or a dynamic anchor. */
export function compileEnv(reg: Registry, env: Env): Env {
  const same = reg.compiling.find(
    (e) => e.schema === env.schema && e.root === env.root && e.baseId === env.baseId,
  );
  if (same) return same;
  const rootId = getFullPath(env.root.baseId);
  reg.compiling.push(env);
  try {
    const schema = env.schema;
    let compiled: Compiled;
    if (typeof schema === "object" && schema !== null && schemaHasRules(schema)) {
      const it = new ItImpl({
        schema,
        env,
        baseId: env.baseId || rootId,
        rootId,
        isUnitRoot: true,
        reg,
      });
      compiled = buildNode(it);
    } else {
      compiled = { fn: schema === false ? falseSchema : undefined, props: undefined, items: undefined };
    }
    const fn = compiled.fn;
    env.validate = fn ?? (() => true);
    env.evaluated = { props: compiled.props, items: compiled.items };
    return env;
  } catch (e) {
    env.validate = undefined;
    env.evaluated = undefined;
    throw e;
  } finally {
    reg.compiling.splice(reg.compiling.indexOf(env), 1);
  }
}
